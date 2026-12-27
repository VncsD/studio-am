// Telegram Bot API, with plain `fetch`. Only what the bot uses.
import { z } from 'zod'

/** Something she sent, as it travels through the queue: a message, or a tap on a button. */
export interface BotMessage {
  /** Telegram's `update_id`. The same message delivered twice has the same one. */
  updateId: number
  /** Where to answer. In a private chat, it also tells who is talking. */
  chatId: number
  /** When she sent it, in UTC. Telegram does not say when a button was tapped: it is when it arrived. */
  sentAt: string
  /** Missing in photos, audios, stickers… */
  text?: string
  /** `data` is what we put in the button. */
  tap?: { id: string; data: string }
}

export interface Button {
  label: string
  /** Comes back when she taps it. At most 64 bytes. */
  data: string
}

export interface Reply {
  text: string
  /** One per line, below the message. */
  buttons?: Button[]
  /** The question this message asks, if any. */
  questionId?: string
}

// Everything the bot does not need is left out. Other kinds of update match neither.
const person = z.object({ id: z.number().int() })
const chat = z.object({ id: z.number().int(), type: z.string() })
const updateSchema = z.union([
  z.object({
    update_id: z.number().int(),
    message: z.object({
      date: z.number().int(),
      from: person,
      chat,
      text: z.string().optional(),
    }),
  }),
  z.object({
    update_id: z.number().int(),
    callback_query: z.object({
      id: z.string(),
      from: person,
      message: z.object({ chat }),
      data: z.string(),
    }),
  }),
])

/**
 * What she sent in this update, if it comes from someone in `allowedUserIds` (Telegram user ids,
 * separated by commas) in a private chat. In a group, other people would read the answers.
 */
export function readMessage(update: unknown, allowedUserIds: string): BotMessage | undefined {
  const parsed = updateSchema.safeParse(update)
  if (!parsed.success) return undefined
  const { data } = parsed
  const { from } = 'message' in data ? data.message : data.callback_query
  const { chat } = 'message' in data ? data.message : data.callback_query.message

  const allowed = allowedUserIds.split(',').map((id) => id.trim())
  if (chat.type !== 'private' || !allowed.includes(String(from.id))) return undefined

  const common = { updateId: data.update_id, chatId: chat.id }
  if ('message' in data) {
    const { date, text } = data.message
    return { ...common, sentAt: new Date(date * 1000).toISOString(), text }
  }
  const { id, data: buttonData } = data.callback_query
  return { ...common, sentAt: new Date().toISOString(), tap: { id, data: buttonData } }
}

async function call(env: Env, method: string, body: object): Promise<Response> {
  const token = env.TELEGRAM_BOT_TOKEN
  if (!token) throw new Error('Telegram is not configured')

  // The address contains the token, so an error of `fetch` itself must not reach the logs.
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null)
  if (!response) throw new Error('Telegram could not be reached')
  // Only the status: the description may repeat what was sent, and this ends up in the logs.
  if (!response.ok) throw new Error(`Telegram refused ${method}: ${response.status}`)
  return response
}

const sentSchema = z.object({ result: z.object({ date: z.number().int() }) })

/** Answers her. Returns when Telegram delivered it, by the same clock that dates her messages. */
export async function sendReply(env: Env, chatId: number, reply: Reply): Promise<string> {
  const response = await call(env, 'sendMessage', {
    chat_id: chatId,
    text: reply.text,
    reply_markup: reply.buttons && {
      inline_keyboard: reply.buttons.map(({ label, data }) => [
        { text: label, callback_data: data },
      ]),
    },
  })
  const sent = sentSchema.safeParse(await response.json().catch(() => null))
  return sent.success
    ? new Date(sent.data.result.date * 1000).toISOString()
    : new Date().toISOString()
}

/** Stops the loading sign on the button she tapped. */
export async function acknowledgeTap(env: Env, tapId: string): Promise<void> {
  await call(env, 'answerCallbackQuery', { callback_query_id: tapId })
}
