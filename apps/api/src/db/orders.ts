import type { CreateOrder, ListOrders, OrderCustomer, SOURCES } from '@studio-am/shared'
import { and, asc, eq, gte, inArray, isNull, lte, ne, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import { ulid } from 'ulid'
import { type OrderChange, OrderError } from '../domain/orders'
import type { Db } from './client'
import { CUSTOMER_ERRORS, saveAll, type Write } from './save'
import { customers, ledgerEntries, orderPayments, orders } from './schema'

type Source = (typeof SOURCES)[number]

/** The id to store in the order, plus what to save about the customer: a new one or a missing phone. */
async function resolveCustomer(
  db: Db,
  customer: OrderCustomer,
): Promise<{ customerId: string; writes: Write[] }> {
  if ('id' in customer) {
    const { id: customerId, phone } = customer
    const [saved] = await db
      .select({ phone: customers.phone })
      .from(customers)
      .where(eq(customers.id, customerId))
    if (!saved) throw new OrderError('customer_not_found')
    if (saved.phone) return { customerId, writes: [] }
    if (!phone) throw new OrderError('customer_phone_required')
    return {
      customerId,
      writes: [
        db
          .update(customers)
          .set({ phone })
          .where(and(eq(customers.id, customerId), isNull(customers.phone))),
      ],
    }
  }
  const customerId = ulid()
  return {
    customerId,
    writes: [db.insert(customers).values({ ...customer, id: customerId })],
  }
}

/**
 * Saves an order and, when needed, its customer and deposit. Returns the order id.
 * `alsoSave` goes in the same batch: either all of it is saved or nothing is.
 */
export async function createOrder(
  db: Db,
  input: CreateOrder,
  source: Source,
  { rawMessage, alsoSave = [] }: { rawMessage?: string; alsoSave?: Write[] } = {},
): Promise<string> {
  const { id = ulid(), customer, deposit, ...fields } = input
  // The same request sent again after a lost answer: the order is already there.
  if (input.id) {
    const [saved] = await db.select({ id: orders.id }).from(orders).where(eq(orders.id, input.id))
    if (saved) return saved.id
  }
  const { customerId, writes } = await resolveCustomer(db, customer)

  writes.push(db.insert(orders).values({ ...fields, id, customerId, source, rawMessage }))
  if (deposit) {
    writes.push(
      db.insert(orderPayments).values({ ...deposit, orderId: id, kind: 'deposit', source }),
    )
  }

  await saveAll(db, [...writes, ...alsoSave], CUSTOMER_ERRORS)
  return id
}

const customerSummary = { id: customers.id, name: customers.name, phone: customers.phone }

/** Orders for the agenda and the collections list, in delivery order. */
export function listOrders(db: Db, { from, to, status }: ListOrders) {
  return (
    db
      .select({
        id: orders.id,
        description: orders.description,
        dueDate: orders.dueDate,
        duePeriod: orders.duePeriod,
        status: orders.status,
        customer: customerSummary,
        receivedCents: sql<number>`coalesce(sum(${orderPayments.amountCents}), 0)`,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      // Left join: orders with nothing paid must show up too.
      .leftJoin(orderPayments, eq(orderPayments.orderId, orders.id))
      .where(
        and(
          from ? gte(orders.dueDate, from) : undefined,
          to ? lte(orders.dueDate, to) : undefined,
          status ? eq(orders.status, status) : undefined,
        ),
      )
      .groupBy(orders.id)
      .orderBy(
        asc(orders.dueDate),
        // Alphabetical order would put the afternoon before the morning.
        sql`CASE ${orders.duePeriod} WHEN 'morning' THEN 1 WHEN 'afternoon' THEN 2 ELSE 3 END`,
        asc(orders.id),
      )
  )
}

/** Orders still to be closed: open, or delivered and not fully paid. */
export const listActiveOrders = (db: Db) =>
  db
    .select({
      id: orders.id,
      description: orders.description,
      dueDate: orders.dueDate,
      status: orders.status,
      updatedAt: orders.updatedAt,
      customerName: customers.name,
      customerPhone: customers.phone,
      receivedCents: sql<number>`coalesce(sum(${orderPayments.amountCents}), 0)`,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .leftJoin(orderPayments, eq(orderPayments.orderId, orders.id))
    .where(inArray(orders.status, ['open', 'delivered']))
    .groupBy(orders.id)
    .orderBy(asc(orders.dueDate), asc(orders.id))

export type ActiveOrder = Awaited<ReturnType<typeof listActiveOrders>>[number]

/** Every order that was not cancelled, past ones included: the calendar is also a history. */
export const listCalendarOrders = (db: Db) =>
  db
    .select({
      id: orders.id,
      customerName: customers.name,
      description: orders.description,
      dueDate: orders.dueDate,
      duePeriod: orders.duePeriod,
      status: orders.status,
      // A new customer name also changes the event.
      updatedAt: sql<string>`max(${orders.updatedAt}, ${customers.updatedAt})`,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(ne(orders.status, 'cancelled'))
    .orderBy(asc(orders.dueDate), asc(orders.id))

export async function findOrder(db: Db, id: string) {
  const reversals = alias(ledgerEntries, 'reversals')
  const [[order], [customer], payments, [sale]] = await db.batch([
    db.select().from(orders).where(eq(orders.id, id)),
    // On its own: in a batch, D1 returns rows as objects, so two selected columns called `id` would
    // overwrite each other.
    db
      .select(customerSummary)
      .from(customers)
      .innerJoin(orders, eq(orders.customerId, customers.id))
      .where(eq(orders.id, id)),
    db.select().from(orderPayments).where(eq(orderPayments.orderId, id)).orderBy(orderPayments.id),
    // The sale nobody reversed. The join finds the reversal of each sale; none means it still counts.
    db
      .select({
        id: ledgerEntries.id,
        amountCents: ledgerEntries.amountCents,
        occurredOn: ledgerEntries.occurredOn,
        description: ledgerEntries.description,
      })
      .from(ledgerEntries)
      .leftJoin(reversals, eq(reversals.reversesId, ledgerEntries.id))
      .where(
        and(eq(ledgerEntries.orderId, id), eq(ledgerEntries.kind, 'sale'), isNull(reversals.id)),
      ),
  ])
  return order && customer && { ...order, customer, payments, sale }
}

export type OrderWithPayments = NonNullable<Awaited<ReturnType<typeof findOrder>>>

/**
 * Reads an order, asks a domain rule what changes, and saves it all in one atomic batch:
 * `changeOrder(db, id, 'app', (order) => complete(order, new Date()))`.
 * `alsoSave` goes in the same batch.
 */
export async function changeOrder(
  db: Db,
  id: string,
  source: Source,
  decide: (order: OrderWithPayments) => OrderChange,
  alsoSave: Write[] = [],
): Promise<void> {
  const order = await findOrder(db, id)
  if (!order) throw new OrderError('order_not_found')
  const { status, details, payment, corrections, reverseSale, sale, ...timestamps } = decide(order)
  const { customer, ...fields } = details ?? {}
  const { customerId, writes } = customer
    ? await resolveCustomer(db, customer)
    : { customerId: undefined, writes: [] as Write[] }

  // D1 has no interactive transactions, so another request (a double tap on "Finalizar") may have
  // changed the order since it was read. In that case the CASE yields NULL, the NOT NULL column
  // refuses it, and the whole batch rolls back. A WHERE would just skip this row and save the rest.
  writes.push(
    db
      .update(orders)
      .set({
        ...fields,
        customerId,
        ...timestamps,
        // Always moves forward, so two writes in the same millisecond still look different.
        updatedAt: new Date(Math.max(Date.now(), Date.parse(order.updatedAt) + 1)).toISOString(),
        status: sql`CASE WHEN ${orders.updatedAt} = ${order.updatedAt} AND ${orders.status} = ${order.status} THEN ${status} END`,
      })
      .where(eq(orders.id, id)),
  )

  for (const correction of corrections ?? []) {
    const target = and(eq(orderPayments.id, correction.id), eq(orderPayments.orderId, id))
    if ('remove' in correction) {
      writes.push(db.delete(orderPayments).where(target))
    } else {
      const { amountCents, paidOn } = correction
      writes.push(db.update(orderPayments).set({ amountCents, paidOn }).where(target))
    }
  }
  if (payment) writes.push(db.insert(orderPayments).values({ ...payment, orderId: id, source }))

  const saleEntry = { type: 'income', category: 'sale', orderId: id, source: 'system' } as const
  if (reverseSale && order.sale) {
    const { id: reversesId, ...copied } = order.sale
    writes.push(
      db.insert(ledgerEntries).values({ ...saleEntry, ...copied, kind: 'reversal', reversesId }),
    )
  }
  if (sale) writes.push(db.insert(ledgerEntries).values({ ...saleEntry, ...sale, kind: 'sale' }))

  await saveAll(db, [...writes, ...alsoSave], {
    ...CUSTOMER_ERRORS,
    'NOT NULL constraint failed: orders.status': 'conflict',
  })
}
