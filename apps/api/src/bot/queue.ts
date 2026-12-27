import { createDb } from '../db/client'
import { isProcessed, markProcessed } from '../db/messages'
import { type BotMessage, sendText } from '../lib/telegram'
import { botMessages } from './messages'

/**
 * Handles what the webhook stored. When something fails, the message goes back to the queue:
 * Telegram already got its answer and will not send it again.
 */
export async function handleQueue(batch: MessageBatch<BotMessage>, env: Env): Promise<void> {
  for (const message of batch.messages) {
    try {
      await handleMessage(message.body, env)
    } catch (error) {
      // A database error repeats the values of the query. Its cause does not.
      const cause = error instanceof Error ? (error.cause ?? error) : error
      console.error('Bot message failed', cause instanceof Error ? cause.message : 'unknown error')
      // 30 seconds, 1 minute, 2 minutes… An outage lasts longer than a few quick tries.
      message.retry({ delaySeconds: 30 * 2 ** (message.attempts - 1) })
    }
  }
}

async function handleMessage(message: BotMessage, env: Env): Promise<void> {
  const db = createDb(env.DB)
  const id = `telegram:${message.updateId}`
  // Both Telegram and the queue may deliver the same message more than once.
  if (await isProcessed(db, id)) return
  await sendText(env, message.chatId, message.text ? botMessages.received : botMessages.textOnly)
  // Only now: marked before, a message that failed would never be tried again.
  await markProcessed(db, id)
}
