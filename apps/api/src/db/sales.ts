import { asc, count, eq, sql } from 'drizzle-orm'
import type { Db } from './client'
import { customers, ledgerEntries } from './schema'

const month = sql<string>`substr(${ledgerEntries.occurredOn}, 1, 7)`
// A reversal cancels the entry it reverses, in the same month: it subtracts from both sums.
const sales = sql<number>`sum(CASE ${ledgerEntries.kind} WHEN 'reversal' THEN -1 ELSE 1 END)`
const amountCents = sql<number>`sum(CASE ${ledgerEntries.kind} WHEN 'reversal' THEN -${ledgerEntries.amountCents} ELSE ${ledgerEntries.amountCents} END)`

/**
 * What the home screen shows: the sales of each month, oldest first, and how many customers exist.
 * A sale is a completed order. Months without any are left out.
 */
export async function salesSummary(db: Db) {
  const [months, [total]] = await db.batch([
    db
      .select({
        month: month.as('month'),
        sales: sales.as('sales'),
        amountCents: amountCents.as('amount_cents'),
      })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.category, 'sale'))
      .groupBy(month)
      .having(sql`${sales} > 0`)
      .orderBy(asc(month)),
    db.select({ customers: count() }).from(customers),
  ])
  return { months, customers: total?.customers ?? 0 }
}
