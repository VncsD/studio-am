import { eq } from 'drizzle-orm'
import type { Db } from './client'
import { processedMessages } from './schema'

export async function isProcessed(db: Db, id: string): Promise<boolean> {
  const [found] = await db
    .select({ id: processedMessages.id })
    .from(processedMessages)
    .where(eq(processedMessages.id, id))
  return found !== undefined
}

export async function markProcessed(db: Db, id: string): Promise<void> {
  await db.insert(processedMessages).values({ id }).onConflictDoNothing()
}
