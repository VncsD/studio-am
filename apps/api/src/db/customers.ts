import type { UpdateCustomer } from '@studio-am/shared'
import { eq } from 'drizzle-orm'
import { OrderError } from '../domain/orders'
import type { Db } from './client'
import { CUSTOMER_ERRORS, saveAll } from './save'
import { customers, nameKey } from './schema'

/** Every customer by name, to choose from when creating an order. */
export const listCustomers = (db: Db) =>
  db
    .select({ id: customers.id, name: customers.name, phone: customers.phone })
    .from(customers)
    .orderBy(nameKey(customers.name))

/** Orders point to the customer, so every one of them shows the new name and phone. */
export async function updateCustomer(db: Db, id: string, changes: UpdateCustomer): Promise<void> {
  // An UPDATE that finds no row is not an error for the database.
  const [saved] = await db.select({ id: customers.id }).from(customers).where(eq(customers.id, id))
  if (!saved) throw new OrderError('customer_not_found')
  await saveAll(
    db,
    [db.update(customers).set(changes).where(eq(customers.id, id))],
    CUSTOMER_ERRORS,
  )
}
