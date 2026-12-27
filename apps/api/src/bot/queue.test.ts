// The queue consumer answers each message once, and tries again when something fails
// (docs/02-architecture.md, "Bot messages"). Telegram is always mocked.
import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { BotMessage } from '../lib/telegram'
import { handleQueue } from './queue'

const bindings = {
  ...env,
  TELEGRAM_BOT_TOKEN: 'fictional-token',
}

const message = (updateId: number): BotMessage => ({
  updateId,
  chatId: 900000001,
  sentAt: '2027-01-15T12:00:00.000Z',
  // No text: answered without the LLM.
})

const deliver = async (body: BotMessage, { attempts = 1, overrides = {} } = {}) => {
  const retry = vi.fn()
  const queued = { id: 'queue-1', timestamp: new Date(), attempts, body, ack: vi.fn(), retry }
  const batch = { queue: 'messages', messages: [queued], ackAll: vi.fn(), retryAll: retry }
  let failed = false
  await handleQueue(batch as unknown as MessageBatch<BotMessage>, {
    ...bindings,
    ...overrides,
  }).catch(() => {
    failed = true
  })
  // Cloudflare delivers it again only if the handler threw or asked for it.
  return {
    willRetry: failed || retry.mock.calls.length > 0,
    delay: retry.mock.calls[0]?.[0]?.delaySeconds as number,
  }
}

const telegram = vi.fn<typeof fetch>()
const sent = () => Response.json({ ok: true, result: { message_id: 1 } })
const refused = () => Response.json({ ok: false, error_code: 500 }, { status: 500 })

beforeEach(() => {
  telegram.mockReset().mockImplementation(async () => sent())
  vi.spyOn(globalThis, 'fetch').mockImplementation(telegram)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

it('answers a message delivered twice only once, in her chat', async () => {
  await deliver(message(1))
  await deliver(message(1))

  expect(telegram).toHaveBeenCalledTimes(1)
  const [url, init] = telegram.mock.calls[0] ?? []
  expect(String(url)).toBe('https://api.telegram.org/botfictional-token/sendMessage')
  expect(JSON.parse(String(init?.body))).toMatchObject({ chat_id: 900000001 })
})

it('tries again after a failed send, until the answer goes out', async () => {
  telegram.mockResolvedValueOnce(refused())

  expect((await deliver(message(2))).willRetry).toBe(true)
  expect((await deliver(message(2), { attempts: 2 })).willRetry).toBe(false)
  await deliver(message(2))

  // The failure, the warning about it and the retry; nothing after the answer was sent.
  expect(telegram).toHaveBeenCalledTimes(3)
})

it('tries again when the database fails', async () => {
  const DB = {
    prepare: () => {
      throw new Error('database is down')
    },
  }

  expect((await deliver(message(3), { overrides: { DB } })).willRetry).toBe(true)
})

it('waits from 30 seconds up to about 1 hour, about 2 hours in 8 tries', async () => {
  telegram.mockImplementation(async () => refused())

  const delays: number[] = []
  for (let attempts = 1; attempts <= 8; attempts++) {
    delays.push((await deliver(message(4), { attempts })).delay)
  }

  expect(delays[0]).toBe(30)
  expect(delays).toEqual([...delays].sort((a, b) => a - b))
  expect(Math.max(...delays)).toBeLessThanOrEqual(1.1 * 3600) // "About": 30 s doubled is 64 min.
  const hours = delays.reduce((sum, delay) => sum + delay, 0) / 3600
  expect(hours).toBeGreaterThan(1.75)
  expect(hours).toBeLessThan(2.25)
})
