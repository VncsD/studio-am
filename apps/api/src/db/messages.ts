import { and, eq, isNull } from 'drizzle-orm'
import type { Reply } from '../lib/telegram'
import type { Db } from './client'
import type { Write } from './save'
import { pendingActions, processedMessages } from './schema'

/** Undefined when the message was not handled yet. `reply` is null once the answer went out. */
export async function findProcessed(
  db: Db,
  id: string,
): Promise<{ reply: Reply | null } | undefined> {
  const [found] = await db
    .select({ reply: processedMessages.reply })
    .from(processedMessages)
    .where(eq(processedMessages.id, id))
  return found
}

/**
 * Goes in the same batch as what the message changed. So a message counts exactly once, and if the
 * answer cannot be sent, the next try only sends it.
 */
export const processed = (db: Db, id: string, reply: Reply): Write =>
  db.insert(processedMessages).values({ id, reply })

/** For what changes nothing else and was already sent. */
export async function markProcessed(db: Db, id: string): Promise<void> {
  await db.insert(processedMessages).values({ id }).onConflictDoNothing()
}

/** The answer went out. If it asks something, that question can be answered from now on. */
export async function markSent(db: Db, id: string, reply: Reply, sentAt: string): Promise<void> {
  const sent = db.update(processedMessages).set({ reply: null }).where(eq(processedMessages.id, id))
  if (!reply.questionId) {
    await sent
    return
  }
  await db.batch([
    sent,
    db
      .update(pendingActions)
      .set({ askedAt: sentAt })
      // A repeated question keeps the time of the first one: she may have answered that one already.
      .where(and(eq(pendingActions.questionId, reply.questionId), isNull(pendingActions.askedAt))),
  ])
}
