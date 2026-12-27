import { createDb } from '../db/client'
import { findProcessed, markProcessed, markSent } from '../db/messages'
import { findPending } from '../db/pending-actions'
import { acknowledgeTap, type BotMessage, sendReply } from '../lib/telegram'
import { respond } from './conversation'
import { type DailySummary, dailySummary, ownerChat } from './daily-summary'
import { botMessages } from './messages'

/** The first try, plus `max_retries` in wrangler.toml. */
const MAX_ATTEMPTS = 9

const messageId = (message: BotMessage) => `telegram:${message.updateId}`

/**
 * Handles what the webhook and the cron stored. When something fails, it goes back to the queue:
 * Telegram already got its answer and will not send it again.
 */
export async function handleQueue(
  batch: MessageBatch<BotMessage | DailySummary>,
  env: Env,
): Promise<void> {
  for (const message of batch.messages) {
    const { body } = message
    try {
      await ('summaryOf' in body ? sendSummary(body, env) : handleMessage(body, env))
    } catch (error) {
      // A database error repeats the values of the query. Its cause does not.
      const cause = error instanceof Error ? (error.cause ?? error) : error
      console.error('Bot message failed', cause instanceof Error ? cause.message : 'unknown error')
      const isLast = message.attempts >= MAX_ATTEMPTS
      // The warnings are about something she sent. She did not ask for the summary.
      if (!('summaryOf' in body) && (message.attempts === 1 || isLast)) {
        await warn(body, env, isLast)
      }
      // 30 seconds, 1 minute, 2 minutes… An outage lasts longer than a few quick tries.
      if (!isLast) message.retry({ delaySeconds: 30 * 2 ** (message.attempts - 1) })
    }
  }
}

async function handleMessage(message: BotMessage, env: Env): Promise<void> {
  const db = createDb(env.DB)
  const id = messageId(message)
  // Both Telegram and the queue may deliver the same message more than once. If it was handled but
  // the answer did not go out, only the answer is missing.
  const done = await findProcessed(db, id)
  if (done && !done.reply) return
  if (done?.reply?.questionId) {
    // She may have moved on while it waited. An old summary below a newer one would make her confirm
    // the wrong order.
    const pending = await findPending(db, message.chatId)
    if (pending?.questionId !== done.reply.questionId) {
      await markSent(db, id, done.reply, new Date().toISOString())
      return
    }
  }
  const reply = done?.reply ?? (await respond({ env, db, message, id }))

  // Only cosmetic, and Telegram refuses it when the tap is old.
  if (message.tap) await acknowledgeTap(env, message.tap.id).catch(() => {})
  const sentAt = await sendReply(env, message.chatId, reply)
  await markSent(db, id, reply, sentAt)
}

async function sendSummary({ summaryOf }: DailySummary, env: Env): Promise<void> {
  const chatId = ownerChat(env)
  if (chatId === undefined) {
    console.error('Daily summary: TELEGRAM_OWNER_USER_ID is missing or not on the allowlist')
    return
  }
  const db = createDb(env.DB)
  const id = `summary:${summaryOf}`
  if (await findProcessed(db, id)) return
  const summary = await dailySummary(db, summaryOf)
  if (!summary) return
  await sendReply(env, chatId, summary)
  // Only now, unlike her messages: nothing else was saved, and a new try should read the orders
  // again.
  await markProcessed(db, id)
}

/** Tells her about the trouble, if Telegram still works. At most twice for each message. */
async function warn(message: BotMessage, env: Env, isLast: boolean): Promise<void> {
  try {
    const text = isLast ? await gaveUpText(message, env) : botMessages.stillFailing
    await sendReply(env, message.chatId, { text })
  } catch {
    console.error('Could not warn about the failure')
  }
}

/** "Not saved" is only said when it is certain. */
async function gaveUpText(message: BotMessage, env: Env): Promise<string> {
  const done = await findProcessed(createDb(env.DB), messageId(message)).catch(() => 'unknown')
  return done ? botMessages.gaveUpUnsure : botMessages.gaveUp
}
