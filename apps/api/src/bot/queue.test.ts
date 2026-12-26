// The queue consumer answers each message once, even when it is delivered again
// (docs/02-architecture.md, "WhatsApp webhook flow"). Meta is always mocked.
import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { BotMessage } from '../lib/whatsapp'
import { handleQueue } from './queue'

const bindings = {
  ...env,
  WHATSAPP_TOKEN: 'fictional-token',
  WHATSAPP_PHONE_NUMBER_ID: '100000000000001',
}

const deliver = async (body: BotMessage) => {
  const retry = vi.fn()
  const message = { id: 'queue-1', timestamp: new Date(), attempts: 1, body, ack: vi.fn(), retry }
  const batch = { queue: 'messages', messages: [message], ackAll: vi.fn(), retryAll: retry }
  let failed = false
  await handleQueue(batch as unknown as MessageBatch<BotMessage>, bindings).catch(() => {
    failed = true
  })
  // Cloudflare delivers it again only if the handler threw or asked for it.
  return { willRetry: failed || retry.mock.calls.length > 0 }
}

const meta = vi.fn<typeof fetch>()
const sent = () => Response.json({ messages: [{ id: 'wamid.fictional-reply' }] })

beforeEach(() => {
  meta.mockReset().mockImplementation(async () => sent())
  vi.spyOn(globalThis, 'fetch').mockImplementation(meta)
})
afterEach(() => vi.restoreAllMocks())

it('answers a message delivered twice only once', async () => {
  const message = {
    id: 'wamid.repeated',
    from: { phone: '+5511990000001' },
    text: 'Oi',
    forwarded: false,
  }

  await deliver(message)
  await deliver(message)

  expect(meta).toHaveBeenCalledTimes(1)
  expect(String(meta.mock.calls[0]?.[1]?.body)).toContain('5511990000001')
})

it('tries again after a failed send, until the answer goes out', async () => {
  const message = {
    id: 'wamid.failed',
    from: { userId: 'BR.00000000000000000001' },
    text: 'Oi',
    forwarded: false,
  }
  meta.mockResolvedValueOnce(Response.json({ error: { code: 1 } }, { status: 500 }))

  expect(await deliver(message)).toEqual({ willRetry: true })
  expect(await deliver(message)).toEqual({ willRetry: false })
  await deliver(message)

  // The failure and the retry; nothing after the answer was sent.
  expect(meta).toHaveBeenCalledTimes(2)
})
