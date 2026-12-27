// How well Claude understands her messages (docs/04-bot.md, "Parser regression suite").
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { type InterpretedMessage, parseCents, parsePhone } from '@studio-am/shared'
import { expect, it } from 'vitest'
import { answerPrompt, messagePrompt } from '../src/bot/prompt'
import { fold } from '../src/bot/question'
import { resolveDate } from '../src/domain/due-date'
import { callClaude } from '../src/lib/llm'
import { DRAFT, type Example, examples } from './fixtures/messages/orders'

const TARGET = 0.9
const AT_ONCE = 6
// A Wednesday, so that every weekday and "amanhã" are different days.
const TODAY = '2027-01-27'
const SENT_AT = `${TODAY}T15:00:00.000Z`
/** US$ per token (docs/08-setup-and-costs.md). */
const PRICE = { input: 0.1 / 1e6, output: 0.5 / 1e6 }

/** What the bot makes of each field, so that two ways of saying the same thing are equal. */
function meaning(message: Partial<InterpretedMessage>) {
  const { customerName, customerPhone, description, dueDate, duePeriod, payment } = message
  return {
    customerName: fold(customerName ?? ''),
    customerPhone: parsePhone(customerPhone ?? ''),
    description: fold(description ?? ''),
    // To find an existing order, the bot uses the words themselves ("dia 10" of any month).
    dueDate:
      dueDate && message.intent !== 'create_order'
        ? JSON.stringify(Object.entries(dueDate).sort())
        : dueDate && resolveDate(dueDate, TODAY),
    duePeriod: duePeriod ?? undefined,
    range: message.range ?? undefined,
    payment: payment?.kind ?? 'not_mentioned',
    amountCents: payment?.kind === 'paid' ? parseCents(payment.amount ?? '') : undefined,
  }
}

/** The fields that came out wrong. */
function mistakes({ expected, step }: Example, answer: InterpretedMessage | undefined): string[] {
  if (!answer) return ['no valid answer']
  if (answer.intent !== expected.intent) return [`intent: ${answer.intent}`]
  if (['query_receivables', 'several_orders', 'other'].includes(expected.intent)) return []

  const wanted = meaning(expected)
  // Repeating exactly what the order already has changes nothing: the bot compares the two.
  const isEcho = (field: string) =>
    step !== undefined &&
    (field === 'customerName' || field === 'description') &&
    !wanted[field] &&
    answer[field] === DRAFT[field]
  return (
    Object.entries(meaning(answer))
      .filter(
        ([field, value]) =>
          (value ?? undefined) !== (wanted[field as keyof typeof wanted] ?? undefined),
      )
      .filter(([field]) => !isEcho(field))
      // The bot does not use the period to find an existing order.
      .filter(([field]) => expected.intent === 'create_order' || field !== 'duePeriod')
      .map(
        ([field, value]) => `${field}: ${value} (expected ${wanted[field as keyof typeof wanted]})`,
      )
  )
}

it('understands at least 90% of the messages', async () => {
  const vars = parseEnv(readFileSync(`${import.meta.dirname}/../.dev.vars`).toString())
  const apiKey = vars.ANTHROPIC_API_KEY
  if (!apiKey) throw new Error('Fill in ANTHROPIC_API_KEY in apps/api/.dev.vars')

  const usage = { input: 0, output: 0 }
  const failures: string[] = []
  const waiting = [...examples]
  const work = async () => {
    for (let example = waiting.shift(); example; example = waiting.shift()) {
      const { step, text } = example
      const prompt = step
        ? answerPrompt(
            step,
            step === 'edit' ? DRAFT : { ...DRAFT, dueDate: undefined },
            text,
            SENT_AT,
          )
        : messagePrompt(text, SENT_AT)
      const result = await callClaude(apiKey, prompt)
      usage.input += result.inputTokens
      usage.output += result.outputTokens
      const wrong = mistakes(example, result.answer)
      if (wrong.length > 0) failures.push(`"${text}"\n    ${wrong.join('\n    ')}`)
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, work))

  const accuracy = 1 - failures.length / examples.length
  const cost = usage.input * PRICE.input + usage.output * PRICE.output
  console.log(
    [
      `${examples.length - failures.length} of ${examples.length} right (${(accuracy * 100).toFixed(0)}%)`,
      `${usage.input} input and ${usage.output} output tokens, US$ ${cost.toFixed(4)}`,
      ...failures,
    ].join('\n'),
  )
  expect(accuracy).toBeGreaterThanOrEqual(TARGET)
})
