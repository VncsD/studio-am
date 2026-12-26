import type { BatchItem } from 'drizzle-orm/batch'
import { OrderError, type OrderErrorCode } from '../domain/orders'
import type { Db } from './client'

export type Write = BatchItem<'sqlite'>

/** The constraints a customer can break, to pass to `saveAll`. */
export const CUSTOMER_ERRORS = {
  customers_name_unique: 'customer_name_taken',
  'customers.phone': 'customer_phone_taken',
  'FOREIGN KEY': 'customer_not_found',
} satisfies Record<string, OrderErrorCode>

/** Saves everything or nothing. Constraint errors we expect become an OrderError. */
export async function saveAll(db: Db, writes: Write[], codes: Record<string, OrderErrorCode>) {
  const [first, ...rest] = writes
  if (!first) return
  try {
    await db.batch([first, ...rest])
  } catch (error) {
    // Drizzle may wrap the D1 error, so the constraint can be in `cause`.
    for (let e: unknown = error; e instanceof Error; e = e.cause) {
      for (const [text, code] of Object.entries(codes)) {
        if (e.message.includes(text)) throw new OrderError(code)
      }
    }
    throw error
  }
}
