// Telegram Bot API, with plain `fetch`. Only what the bot uses.
import { z } from 'zod'

/** A message she sent, as it travels through the queue. */
export interface BotMessage {
  /** Telegram's `update_id`. The same message delivered twice has the same one. */
  updateId: number
  /** Where to answer. */
  chatId: number
  /** When she sent it, in UTC. */
  sentAt: string
  /** Missing in photos, audios, stickers… */
  text?: string
}

// Everything the bot does not need is left out. Other kinds of update have no `message`.
const updateSchema = z.object({
  update_id: z.number().int(),
  message: z.object({
    date: z.number().int(),
    from: z.object({ id: z.number().int() }),
    chat: z.object({ id: z.number().int(), type: z.string() }),
    text: z.string().optional(),
  }),
})

/**
 * The message in this update, if it comes from someone in `allowedUserIds` (Telegram user ids,
 * separated by commas) in a private chat. In a group, other people would read the answers.
 */
export function readMessage(update: unknown, allowedUserIds: string): BotMessage | undefined {
  const parsed = updateSchema.safeParse(update)
  if (!parsed.success) return undefined
  const { update_id: updateId, message } = parsed.data

  const allowed = allowedUserIds.split(',').map((id) => id.trim())
  if (message.chat.type !== 'private' || !allowed.includes(String(message.from.id))) {
    return undefined
  }
  return {
    updateId,
    chatId: message.chat.id,
    sentAt: new Date(message.date * 1000).toISOString(),
    text: message.text,
  }
}

/** Answers her. */
export async function sendText(env: Env, chatId: number, text: string): Promise<void> {
  const token = env.TELEGRAM_BOT_TOKEN
  if (!token) throw new Error('Telegram is not configured')

  // The address contains the token, so an error of `fetch` itself must not reach the logs.
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  }).catch(() => null)
  if (!response) throw new Error('Telegram could not be reached')
  // Only the status: the description may repeat what was sent, and this ends up in the logs.
  if (!response.ok) throw new Error(`Telegram refused the message: ${response.status}`)
}
