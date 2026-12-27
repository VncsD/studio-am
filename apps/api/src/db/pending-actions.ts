import { and, eq, gt } from 'drizzle-orm'
import type { Db } from './client'
import type { Write } from './save'
import { pendingActions } from './schema'

const DAY_MS = 24 * 60 * 60 * 1000
const inOneDay = () => new Date(Date.now() + DAY_MS).toISOString()

/** What this chat still has to finish, if anything. There is one at a time. */
export async function findPending(db: Db, chatId: number) {
  const [pending] = await db
    .select()
    .from(pendingActions)
    .where(
      and(
        eq(pendingActions.chatId, chatId),
        eq(pendingActions.status, 'pending'),
        gt(pendingActions.expiresAt, new Date().toISOString()),
      ),
    )
  return pending
}

export type PendingAction = NonNullable<Awaited<ReturnType<typeof findPending>>>

export interface NewAction {
  chatId: number
  messageId: string
  intent: string
  questionId: string
  payload: unknown
}

/** Only call it with nothing pending: whatever is still marked as such has expired. */
export const openAction = (db: Db, action: NewAction): Write[] => [
  db
    .update(pendingActions)
    .set({ status: 'expired' })
    .where(and(eq(pendingActions.chatId, action.chatId), eq(pendingActions.status, 'pending'))),
  db.insert(pendingActions).values({ ...action, expiresAt: inOneDay() }),
]

/** The next question of the same action. The buttons of the previous one stop working. */
export const askNext = (db: Db, id: string, questionId: string, payload: unknown): Write =>
  db
    .update(pendingActions)
    .set({ questionId, payload, askedAt: null, expiresAt: inOneDay() })
    .where(eq(pendingActions.id, id))

export const closeAction = (db: Db, id: string, status: 'confirmed' | 'discarded'): Write =>
  db.update(pendingActions).set({ status }).where(eq(pendingActions.id, id))
