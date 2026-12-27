import { saoPauloDate } from '@studio-am/shared'
import { eq, lt, sql } from 'drizzle-orm'
import type { Db } from './client'
import { llmUsage } from './schema'

/** Counts one more call today. False, without counting, when the limit was reached. */
export async function reserveCall(db: Db, limit: number): Promise<boolean> {
  const counted = await db
    .insert(llmUsage)
    .values({ day: saoPauloDate(new Date()), calls: 1 })
    .onConflictDoUpdate({
      target: llmUsage.day,
      set: { calls: sql`${llmUsage.calls} + 1` },
      setWhere: lt(llmUsage.calls, limit),
    })
    .returning({ calls: llmUsage.calls })
  return counted.length > 0
}

export async function recordTokens(db: Db, input: number, output: number): Promise<void> {
  await db
    .update(llmUsage)
    .set({
      inputTokens: sql`${llmUsage.inputTokens} + ${input}`,
      outputTokens: sql`${llmUsage.outputTokens} + ${output}`,
    })
    .where(eq(llmUsage.day, saoPauloDate(new Date())))
}
