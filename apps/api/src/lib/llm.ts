import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { z } from 'zod'
import type { Db } from '../db/client'
import { recordTokens, reserveCall } from '../db/llm-usage'

/** Per São Paulo day, for everyone together (docs/08-setup-and-costs.md). */
export const MAX_CALLS_PER_DAY = 100

/** The LLM will not answer today, and trying again does not help. She can still use the app. */
export class LlmUnavailable extends Error {
  override name = 'LlmUnavailable'
}

export interface Prompt<T> {
  system: string
  content: string
  schema: z.ZodType<T>
}

/**
 * One question to Claude Haiku, answered in the shape of `schema`. Undefined when the answer does
 * not fit it. A passing failure (network, overload) is thrown as a common error, to try again later.
 */
export async function askClaude<T>(env: Env, db: Db, prompt: Prompt<T>): Promise<T | undefined> {
  if (!env.ANTHROPIC_API_KEY) throw new LlmUnavailable('ANTHROPIC_API_KEY is not set')
  if (!(await reserveCall(db, MAX_CALLS_PER_DAY))) throw new LlmUnavailable('Daily limit reached')

  const { answer, inputTokens, outputTokens, stopReason } = await callClaude(
    env.ANTHROPIC_API_KEY,
    prompt,
  )
  await recordTokens(db, inputTokens, outputTokens)
  console.log('LLM call', { inputTokens, outputTokens, stopReason })
  return answer
}

/** The call itself, without the daily limit. Only the parser suite uses it directly. */
export async function callClaude<T>(apiKey: string, { system, content, schema }: Prompt<T>) {
  const client = new Anthropic({ apiKey, timeout: 30_000, maxRetries: 1 })
  const response = await client.messages
    .create({
      model: 'claude-haiku-5-5',
      // Thinking counts too, so it needs more room than the short answer.
      max_tokens: 2048,
      system,
      messages: [{ role: 'user', content }],
      output_config: { effort: 'low', format: zodOutputFormat(schema) },
    })
    .catch((error: unknown) => {
      throw withoutDetails(error)
    })

  const text = response.content.find((block) => block.type === 'text')?.text ?? ''
  const isComplete = response.stop_reason === 'end_turn'
  return {
    answer: isComplete ? schema.safeParse(parseJson(text)).data : undefined,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    stopReason: response.stop_reason,
  }
}

/** Only the status reaches the logs: the details of an error may repeat what she wrote. */
function withoutDetails(error: unknown): Error {
  const status = error instanceof Anthropic.APIError ? error.status : undefined
  const message = `Claude did not answer: ${status ?? 'no connection'}`
  // Timeouts, conflicts, rate limits and problems on their side pass. A wrong key or a spend limit
  // does not.
  const passes = !status || status >= 500 || [408, 409, 429].includes(status)
  return passes ? new Error(message) : new LlmUnavailable(message)
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}
