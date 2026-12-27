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

/**
 * One question to Claude Haiku, answered in the shape of `schema`. Undefined when the answer does
 * not fit it. A passing failure (network, overload) is thrown as a common error, to try again later.
 */
export async function askClaude<T>(
  env: Env,
  db: Db,
  { system, content, schema }: { system: string; content: string; schema: z.ZodType<T> },
): Promise<T | undefined> {
  if (!env.ANTHROPIC_API_KEY) throw new LlmUnavailable('ANTHROPIC_API_KEY is not set')
  if (!(await reserveCall(db, MAX_CALLS_PER_DAY))) throw new LlmUnavailable('Daily limit reached')

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 30_000, maxRetries: 1 })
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

  const { input_tokens, output_tokens } = response.usage
  await recordTokens(db, input_tokens, output_tokens)
  console.log('LLM call', { input_tokens, output_tokens, stop_reason: response.stop_reason })

  if (response.stop_reason !== 'end_turn') return undefined
  const text = response.content.find((block) => block.type === 'text')?.text ?? ''
  return schema.safeParse(parseJson(text)).data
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
