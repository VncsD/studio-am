// Only Meta may talk to the bot, and only for the people on the allowlist
// (docs/02-architecture.md, "WhatsApp webhook flow" and "Security"; ADR 062).
import { env } from 'cloudflare:workers'
import { expect, it, vi } from 'vitest'
import { app } from '../app'

const PATH = '/webhook/whatsapp'
const SECRET = 'fictional-app-secret'
const VERIFY = 'fictional-verify-token'
const USER_ID = 'BR.00000000000000000001'
const PHONE = '5511990000001'

const setup = (overrides: object = {}) => {
  const sendBatch = vi.fn(async (_: Iterable<{ body: unknown }>) => {})
  const bindings = {
    ...env,
    // Production has the Access login on, and Meta cannot sign in.
    ACCESS: undefined,
    WHATSAPP_APP_SECRET: SECRET,
    WHATSAPP_VERIFY_TOKEN: VERIFY,
    WHATSAPP_ALLOWLIST: '+55 11 99000-0001',
    BOT_QUEUE: { sendBatch },
    ...overrides,
  }
  const enqueued = () => sendBatch.mock.calls.flatMap(([batch]) => [...batch].map((m) => m.body))
  return { bindings, sendBatch, enqueued }
}

const delivery = (value: object) =>
  JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: '100000000000000',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { display_phone_number: '15550000000', phone_number_id: '100000000000001' },
              ...value,
            },
          },
        ],
      },
    ],
  })

/** A text message. Without `from`, it is someone whose phone Meta hides behind a username. */
const text = (from?: string) =>
  delivery({
    contacts: [{ profile: { name: 'Pessoa Fictícia' }, wa_id: from, user_id: USER_ID }],
    messages: [
      {
        from,
        from_user_id: USER_ID,
        id: 'wamid.fictional-1',
        timestamp: '1750000000',
        type: 'text',
        text: { body: 'Bolo para sábado à tarde 🎂' },
      },
    ],
  })

const sign = async (body: string, secret = SECRET) => {
  const bytes = (value: string) => new TextEncoder().encode(value)
  const algorithm = { name: 'HMAC', hash: 'SHA-256' }
  const key = await crypto.subtle.importKey('raw', bytes(secret), algorithm, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes(body)))
  return `sha256=${[...mac].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

const post = (body: string, signature: string | undefined, bindings: object) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (signature) headers['X-Hub-Signature-256'] = signature
  return app.request(PATH, { method: 'POST', headers, body }, bindings)
}

const verify = (token: string | undefined, bindings: object) => {
  const query = new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.challenge': '1158201444' })
  if (token !== undefined) query.set('hub.verify_token', token)
  return app.request(`${PATH}?${query}`, {}, bindings)
}

it("answers Meta's challenge to the right token", async () => {
  const response = await verify(VERIFY, setup().bindings)

  expect(response.status).toBe(200)
  expect(await response.text()).toBe('1158201444')
})

it.each([
  ['a wrong token', 'another-token', {}],
  ['no token, while none is configured', undefined, { WHATSAPP_VERIFY_TOKEN: undefined }],
])('does not answer the challenge to %s', async (_, token, overrides) => {
  const response = await verify(token, setup(overrides).bindings)

  expect(response.ok).toBe(false)
  expect(await response.text()).not.toContain('1158201444')
})

it('enqueues a signed message from an allowed phone and returns 200', async () => {
  const { bindings, enqueued } = setup()
  const body = text(PHONE)

  const response = await post(body, await sign(body), bindings)

  expect(response.status).toBe(200)
  expect(enqueued()).toEqual([
    expect.objectContaining({ id: 'wamid.fictional-1', text: 'Bolo para sábado à tarde 🎂' }),
  ])
})

const signed = text(PHONE)
it.each([
  ['an unsigned body', signed, async () => undefined, {}],
  ['a signature made with another secret', signed, () => sign(signed, 'another-secret'), {}],
  ['a body changed after signing', signed.replace('sábado', 'domingo'), () => sign(signed), {}],
  [
    'everything while the secret is not set',
    signed,
    () => sign(signed),
    { WHATSAPP_APP_SECRET: undefined },
  ],
])('refuses %s', async (_, body, signature, overrides) => {
  const { bindings, sendBatch } = setup(overrides)

  const response = await post(body, await signature(), bindings)

  expect(response.status).toBe(401)
  expect(sendBatch).not.toHaveBeenCalled()
})

it('drops a sender outside the allowlist with a 200', async () => {
  const { bindings, sendBatch } = setup()
  const body = text('5511990000002')

  const response = await post(body, await sign(body), bindings)

  expect(response.status).toBe(200)
  expect(sendBatch).not.toHaveBeenCalled()
})

it.each([
  ['a phone that Meta sends without the extra 9', '551190000001', undefined],
  ['only a user id, with the phone hidden', undefined, USER_ID],
  ['an allowed user id, with a phone that is not listed', '5511990000002', USER_ID],
])('accepts %s', async (_, from, allowlist) => {
  const { bindings, enqueued } = setup(allowlist ? { WHATSAPP_ALLOWLIST: allowlist } : undefined)
  const body = text(from)

  const response = await post(body, await sign(body), bindings)

  expect(response.status).toBe(200)
  expect(enqueued()).toHaveLength(1)
})

it('enqueues nothing for delivery and read receipts', async () => {
  const { bindings, sendBatch } = setup()
  const body = delivery({
    statuses: ['delivered', 'read'].map((status) => ({
      id: 'wamid.fictional-reply',
      status,
      timestamp: '1750000000',
      recipient_id: PHONE,
    })),
  })

  const response = await post(body, await sign(body), bindings)

  expect(response.status).toBe(200)
  expect(sendBatch).not.toHaveBeenCalled()
})

it('fails when the queue fails, so that Meta tries again', async () => {
  const sendBatch = vi.fn().mockRejectedValue(new Error('queue is down'))
  const { bindings } = setup({ BOT_QUEUE: { sendBatch } })
  const body = text(PHONE)

  const response = await post(body, await sign(body), bindings)

  expect(response.status).toBeGreaterThanOrEqual(500)
})
