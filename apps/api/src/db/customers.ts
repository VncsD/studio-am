import type { Db } from './client'
import { customers, nameKey } from './schema'

/** Every customer by name, to choose from when creating an order. */
export const listCustomers = (db: Db) =>
  db
    .select({ id: customers.id, name: customers.name, phone: customers.phone })
    .from(customers)
    .orderBy(nameKey(customers.name))
