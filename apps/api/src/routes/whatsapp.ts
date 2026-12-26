import { Hono } from 'hono'
import { timingSafeEqual } from 'hono/utils/buffer'
import { isSignedByMeta, readMessages } from '../lib/whatsapp'

/**
 * Where Meta delivers her messages. Meta cannot sign in, so this path stays outside the Cloudflare
 * Access login: the signature is what protects it. Without the secrets, it refuses everything.
 */
export const whatsappWebhook = new Hono<{ Bindings: Env }>()
  // Called once, when the address is registered at Meta: it checks that the server is ours.
  .get('/', async (c) => {
    const expected = c.env.WHATSAPP_VERIFY_TOKEN
    const token = c.req.query('hub.verify_token')
    const challenge = c.req.query('hub.challenge')
    if (!expected || !token || !challenge || c.req.query('hub.mode') !== 'subscribe') {
      return c.body(null, 403)
    }
    return (await timingSafeEqual(token, expected)) ? c.text(challenge) : c.body(null, 403)
  })
  .post('/', async (c) => {
    const { WHATSAPP_APP_SECRET: appSecret, WHATSAPP_ALLOWLIST: allowlist = '' } = c.env
    const body = await c.req.arrayBuffer()
    const signature = c.req.header('X-Hub-Signature-256')
    if (!appSecret || !(await isSignedByMeta(body, signature, appSecret))) return c.body(null, 401)

    // Understanding a message takes seconds, and Meta sends it again when the answer is slow. So it
    // only goes to the queue here. If even that fails, the error makes Meta try again later.
    const messages = readMessages(JSON.parse(new TextDecoder().decode(body)), allowlist)
    if (messages.length > 0) {
      await c.env.BOT_QUEUE.sendBatch(messages.map((message) => ({ body: message })))
    }
    return c.body(null, 200)
  })
