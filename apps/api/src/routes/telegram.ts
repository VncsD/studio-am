import { Hono } from 'hono'
import { timingSafeEqual } from 'hono/utils/buffer'
import { readMessage } from '../lib/telegram'

/**
 * Where Telegram delivers her messages. Telegram cannot sign in, so this path stays outside the
 * Cloudflare Access login: the secret, which Telegram repeats in every request, is what protects
 * it. While the secret is not set, it refuses everything.
 */
export const telegramWebhook = new Hono<{ Bindings: Env }>().post('/', async (c) => {
  const { TELEGRAM_WEBHOOK_SECRET: expected, TELEGRAM_ALLOWED_USER_IDS: allowed = '' } = c.env
  const secret = c.req.header('X-Telegram-Bot-Api-Secret-Token')
  if (!expected || !secret || !(await timingSafeEqual(secret, expected))) return c.body(null, 401)

  // Understanding a message takes seconds, and Telegram sends it again when the answer is slow. So
  // it only goes to the queue here. If even that fails, the error makes Telegram try again later.
  const message = readMessage(await c.req.json().catch(() => null), allowed)
  if (message) await c.env.BOT_QUEUE.send(message)
  return c.body(null, 200)
})
