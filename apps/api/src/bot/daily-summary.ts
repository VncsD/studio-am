import { saoPauloDate } from '@studio-am/shared'
import type { Db } from '../db/client'
import { listOrders } from '../db/orders'
import { addDays } from '../domain/due-date'
import type { Reply } from '../lib/telegram'
import { botMessages } from './messages'

/** What the cron puts in the queue. */
export interface DailySummary {
  /** The São Paulo day it is about. */
  summaryOf: string
}

/**
 * Runs at 08:00 in São Paulo. It only goes to the queue, which tries again if something fails: the
 * cron itself would only come back tomorrow.
 */
export async function scheduleSummary(controller: ScheduledController, env: Env): Promise<void> {
  const summaryOf = saoPauloDate(new Date(controller.scheduledTime))
  await env.BOT_QUEUE.send({ summaryOf } satisfies DailySummary)
}

/**
 * The chat of the pastry chef, the only one who gets the summary (ADR 072). A private chat has the
 * same id as the person. She must also be on the allowlist, so that a typo sends it to nobody.
 */
export function ownerChat(env: Env): number | undefined {
  const owner = env.TELEGRAM_OWNER_USER_ID?.trim()
  const allowed = (env.TELEGRAM_ALLOWED_USER_IDS ?? '').split(',').map((id) => id.trim())
  return owner && allowed.includes(owner) ? Number(owner) : undefined
}

/** Orders still to deliver today and in the next two days. Undefined when there is none. */
export async function dailySummary(db: Db, today: string): Promise<Reply | undefined> {
  const orders = await listOrders(db, { from: today, to: addDays(today, 2), status: 'open' })
  if (orders.length === 0) return undefined
  return { text: botMessages.dailySummary(orders, today) }
}
