// Drives the bot end to end through the queue. Telegram and Claude are always mocked; D1 is real
// and local.
import { env } from 'cloudflare:workers'
import type { InterpretedMessage } from '@studio-am/shared'
import { afterEach, beforeEach, vi } from 'vitest'
import { handleQueue } from '../src/bot/queue'
import type { BotMessage } from '../src/lib/telegram'

const bindings = {
  ...env,
  TELEGRAM_BOT_TOKEN: 'fictional-token',
  ANTHROPIC_API_KEY: 'fictional-api-key',
}

export const HER = 900000001
export const DEV = 900000002
export const CARLA = '01BX5ZZKBKACTAV9WEVGEMMVR1'
export const CARLA_SOUZA = '01BX5ZZKBKACTAV9WEVGEMMVR2'
// 01:30 UTC on February 1st: still Sunday, January 31, in São Paulo.
export const START = Date.UTC(2027, 1, 1, 1, 30)

interface Sent {
  chatId: number
  text: string
  buttons: { text: string; callback_data: string }[]
}

/** What the mocked Telegram and Claude saw, and what they answer. Reset before each test. */
export const mock = {
  sent: [] as Sent[],
  llm: [] as (InterpretedMessage | Response)[],
  llmRequests: [] as Record<string, unknown>[],
  telegramDown: false,
}
let updateId = 0

const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init)
  const body = (await request.json()) as {
    model?: string
    chat_id: number
    text: string
    reply_markup?: { inline_keyboard: Sent['buttons'][] }
  }
  if (request.url.startsWith('https://api.anthropic.com/')) {
    mock.llmRequests.push(body)
    const next = mock.llm.length > 1 ? mock.llm.shift() : mock.llm[0]
    if (!next) throw new Error('unexpected call to the LLM')
    if (next instanceof Response) return next.clone()
    return Response.json({
      id: 'msg_fictional',
      type: 'message',
      role: 'assistant',
      model: body.model,
      content: [{ type: 'text', text: JSON.stringify(next) }],
      stop_reason: 'end_turn',
      stop_sequence: null,
      usage: { input_tokens: 700, output_tokens: 80 },
    })
  }
  if (mock.telegramDown) return Response.json({ ok: false }, { status: 500 })
  if (request.url.endsWith('/sendMessage')) {
    mock.sent.push({
      chatId: body.chat_id,
      // Intl puts a non-breaking space after "R$".
      text: body.text.replaceAll('\u00a0', ' '),
      buttons: body.reply_markup?.inline_keyboard.flat() ?? [],
    })
  }
  return Response.json({ ok: true, result: { message_id: 1, date: Math.floor(Date.now() / 1000) } })
}

export const deliver = async (body: BotMessage, attempts = 1) => {
  const retry = vi.fn()
  const queued = { id: 'queue-1', timestamp: new Date(), attempts, body, ack: vi.fn(), retry }
  const batch = { queue: 'messages', messages: [queued], ackAll: vi.fn(), retryAll: retry }
  await handleQueue(batch as unknown as MessageBatch<BotMessage>, bindings).catch(() => {})
}

export const tick = (seconds = 10) => vi.setSystemTime(Date.now() + seconds * 1000)
export const last = (chatId = HER) =>
  mock.sent.filter((message) => message.chatId === chatId).at(-1) as Sent
export const message = (content: Partial<BotMessage>, chatId = HER): BotMessage => {
  tick()
  return { updateId: ++updateId, chatId, sentAt: new Date().toISOString(), ...content }
}
export const say = async (text: string, chatId = HER) => {
  await deliver(message({ text }, chatId))
  return last(chatId)
}
export const button = (label: string, chatId = HER) => {
  const found = last(chatId).buttons.find(({ text }) => text.toLowerCase().includes(label))
  if (!found) throw new Error(`no button "${label}" below: ${last(chatId).text}`)
  return found.callback_data
}
export const tap = async (data: string, chatId = HER) => {
  await deliver(message({ tap: { id: `tap-${updateId}`, data } }, chatId))
  return last(chatId)
}

export const rows = async (sql: string) => (await env.DB.prepare(sql).all()).results
export const addCustomer = (id: string, name: string, phone: string | null) =>
  env.DB.prepare(
    `insert or ignore into customers (id, name, phone, created_at, updated_at) values (?, ?, ?, ?, ?)`,
  )
    .bind(id, name, phone, '2027-01-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z')
    .run()

/** Fake clock and network, and an empty database, around each test of the file that calls it. */
export function setupBot() {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(START)
    Object.assign(mock, { sent: [], llm: [], llmRequests: [], telegramDown: false })
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'log').mockImplementation(() => {})
    // The cash book is append-only, so the orders it points to, and their customers, stay.
    for (const statement of [
      'delete from order_payments',
      `delete from orders where id not in
         (select order_id from ledger_entries where order_id is not null)`,
      'delete from customers where id not in (select customer_id from orders)',
      'delete from pending_actions',
      'delete from processed_messages',
      'delete from llm_usage',
    ]) {
      await env.DB.prepare(statement).run()
    }
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
}
