// Only Telegram may talk to the bot, and only for the people on the allowlist, in a private chat
// (docs/02-architecture.md, "Bot messages" and "Security").
import { env } from 'cloudflare:workers'
import { expect, it, vi } from 'vitest'
import { app } from '../app'

const SECRET = 'fictional-webhook-secret'
const HER_ID = 900000002
const STRANGER_ID = 90000000 // Part of an allowed id, but not one of them.

const setup = (overrides: object = {}) => {
  const send = vi.fn(async (_: unknown) => {})
  const bindings = {
    ...env,
    // Production has the Access login on, and Telegram cannot sign in.
    ACCESS: undefined,
    TELEGRAM_WEBHOOK_SECRET: SECRET,
    TELEGRAM_ALLOWED_USER_IDS: `900000001, ${HER_ID}`,
    BOT_QUEUE: { send },
    ...overrides,
  }
  return { bindings, send }
}

const update = (userId = HER_ID, chat = { id: userId, type: 'private' }) => ({
  update_id: 1001,
  message: {
    message_id: 7,
    from: { id: userId, is_bot: false, first_name: 'Pessoa Fictícia' },
    chat,
    // 2027-02-01 01:30 UTC, still January 31 in São Paulo.
    date: Date.UTC(2027, 1, 1, 1, 30) / 1000,
    text: 'Bolo para sábado à tarde 🎂',
  },
})

const post = (body: object, secret: string | undefined, bindings: object) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (secret !== undefined) headers['X-Telegram-Bot-Api-Secret-Token'] = secret
  const init = { method: 'POST', headers, body: JSON.stringify(body) }
  return app.request('/webhook/telegram', init, bindings)
}

it('enqueues her message, with the time in UTC, and returns 200', async () => {
  const { bindings, send } = setup()

  const response = await post(update(), SECRET, bindings)

  expect(response.status).toBe(200)
  expect(send).toHaveBeenCalledExactlyOnceWith({
    updateId: 1001,
    chatId: HER_ID,
    sentAt: '2027-02-01T01:30:00.000Z',
    text: 'Bolo para sábado à tarde 🎂',
  })
})

it.each([
  ['a wrong secret', 'another-secret', {}],
  ['no secret, while none is configured', undefined, { TELEGRAM_WEBHOOK_SECRET: undefined }],
])('refuses %s with a 401', async (_, secret, overrides) => {
  const { bindings, send } = setup(overrides)

  const response = await post(update(), secret, bindings)

  expect(response.status).toBe(401)
  expect(send).not.toHaveBeenCalled()
})

it.each([
  ['a stranger', update(STRANGER_ID), {}],
  ['her, in a group', update(HER_ID, { id: -100200300, type: 'group' }), {}],
  ['anyone, while no allowlist is set', update(), { TELEGRAM_ALLOWED_USER_IDS: undefined }],
  // Not a new message: anything but a 2xx would make Telegram send it forever.
  ['an update without a message', { update_id: 1002, my_chat_member: {} }, {}],
])('drops %s with a 200', async (_, body, overrides) => {
  const { bindings, send } = setup(overrides)

  const response = await post(body, SECRET, bindings)

  expect(response.status).toBe(200)
  expect(send).not.toHaveBeenCalled()
})

it('fails when the queue fails, so that Telegram sends it again', async () => {
  const send = vi.fn().mockRejectedValue(new Error('queue is down'))
  const { bindings } = setup({ BOT_QUEUE: { send } })

  const response = await post(update(), SECRET, bindings)

  expect(response.status).toBeGreaterThanOrEqual(500)
})

// A tap on a button goes through the same checks as a message.
it.each([
  ['enqueues', 'her', HER_ID, 1],
  ['drops', 'a stranger', STRANGER_ID, 0],
])('%s a button tap from %s, with a 200', async (_, __, userId, calls) => {
  const { bindings, send } = setup()
  const tap = {
    update_id: 1003,
    callback_query: {
      id: 'fictional-tap',
      from: { id: userId, is_bot: false, first_name: 'Pessoa Fictícia' },
      message: { message_id: 8, chat: { id: userId, type: 'private' } },
      data: 'fictional-data',
    },
  }

  const response = await post(tap, SECRET, bindings)

  expect(response.status).toBe(200)
  expect(send).toHaveBeenCalledTimes(calls)
})
