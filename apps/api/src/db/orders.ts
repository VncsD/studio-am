import type { CreateOrder, SOURCES } from '@studio-am/shared'
import { eq, sql } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { ulid } from 'ulid'
import { type OrderChange, OrderError, type OrderErrorCode } from '../domain/orders'
import type { Db } from './client'
import { customers, ledgerEntries, orderPayments, orders } from './schema'

type Source = (typeof SOURCES)[number]

/** Saves an order and, when needed, its customer and deposit. Returns the order id. */
export async function createOrder(db: Db, input: CreateOrder, source: Source): Promise<string> {
  const { customer, deposit, ...fields } = input
  const id = ulid()
  const customerId = 'id' in customer ? customer.id : ulid()

  const insertOrder = db.insert(orders).values({ ...fields, id, customerId, source })
  const writes: [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]] =
    'id' in customer
      ? [insertOrder]
      : [db.insert(customers).values({ ...customer, id: customerId }), insertOrder]
  if (deposit) {
    writes.push(
      db.insert(orderPayments).values({ ...deposit, orderId: id, kind: 'deposit', source }),
    )
  }

  await refusing(db.batch(writes), {
    customers_name_unique: 'customer_name_taken',
    'customers.phone': 'customer_phone_taken',
    'FOREIGN KEY': 'customer_not_found',
  })
  return id
}

export async function findOrder(db: Db, id: string) {
  const [[order], payments] = await db.batch([
    db.select().from(orders).where(eq(orders.id, id)),
    db.select().from(orderPayments).where(eq(orderPayments.orderId, id)).orderBy(orderPayments.id),
  ])
  return order && { ...order, payments }
}

export type OrderWithPayments = NonNullable<Awaited<ReturnType<typeof findOrder>>>

/**
 * Reads an order, asks a domain rule what changes, and saves it all in one atomic batch:
 * `changeOrder(db, id, 'app', (order) => complete(order, new Date()))`.
 */
export async function changeOrder(
  db: Db,
  id: string,
  source: Source,
  decide: (order: OrderWithPayments) => OrderChange,
): Promise<void> {
  const order = await findOrder(db, id)
  if (!order) throw new OrderError('order_not_found')
  const { status, payment, sale, ...timestamps } = decide(order)

  // D1 has no interactive transactions, so another request (a double tap on "Finalizar") may have
  // changed the order since it was read. In that case the CASE yields NULL, the NOT NULL column
  // refuses it, and the whole batch rolls back. A WHERE would just skip this row and save the rest.
  const updateOrder = db
    .update(orders)
    .set({
      ...timestamps,
      // Always moves forward, so two writes in the same millisecond still look different.
      updatedAt: new Date(Math.max(Date.now(), Date.parse(order.updatedAt) + 1)).toISOString(),
      status: sql`CASE WHEN ${orders.updatedAt} = ${order.updatedAt} AND ${orders.status} = ${order.status} THEN ${status} END`,
    })
    .where(eq(orders.id, id))

  const writes: [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]] = [updateOrder]
  if (payment) writes.push(db.insert(orderPayments).values({ ...payment, orderId: id, source }))
  if (sale) {
    writes.push(
      db.insert(ledgerEntries).values({
        ...sale,
        type: 'income',
        kind: 'sale',
        category: 'sale',
        orderId: id,
        source: 'system',
      }),
    )
  }

  await refusing(db.batch(writes), { 'NOT NULL constraint failed: orders.status': 'conflict' })
}

/** Turns the constraint errors we expect into an OrderError. Any other error goes through. */
async function refusing<T>(query: Promise<T>, codes: Record<string, OrderErrorCode>): Promise<T> {
  try {
    return await query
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
