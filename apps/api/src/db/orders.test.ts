// Saving the order rules against a real local D1: atomicity and the cash book.
import { env } from 'cloudflare:workers'
import {
  type CreateOrder,
  createOrderSchema,
  type UpdateOrder,
  updateOrderSchema,
} from '@studio-am/shared'
import { eq } from 'drizzle-orm'
import { ulid } from 'ulid'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cancel,
  complete,
  correctPayments,
  edit,
  OrderError,
  registerPayment,
  reopen,
} from '../domain/orders'
import { createDb, type Db } from './client'
import { changeOrder, createOrder, findOrder, type OrderWithPayments } from './orders'
import { customers, ledgerEntries, orderPayments, orders } from './schema'

const db = createDb(env.DB)

const NOW = new Date('2026-12-15T15:00:00.000Z')

let lastPhone = 900000100
const newPhone = () => `+5500${++lastPhone}`

const newOrder = (o: Partial<CreateOrder> = {}): CreateOrder => ({
  customer: { name: `Cliente Fictício ${crypto.randomUUID()}`, phone: newPhone() },
  description: 'Bolo fictício',
  dueDate: '2026-12-15',
  duePeriod: 'morning',
  deposit: { amountCents: 5000, paidOn: '2026-12-10' },
  ...o,
})

const salesOf = (orderId: string) =>
  db.select().from(ledgerEntries).where(eq(ledgerEntries.orderId, orderId))

async function load(id: string): Promise<OrderWithPayments> {
  const order = await findOrder(db, id)
  if (!order) throw new Error('expected an order')
  return order
}

const completeWithFinal = (id: string, using: Db = db) =>
  changeOrder(using, id, 'app', (order) =>
    complete(order, NOW, { amountCents: 13000, paidOn: '2026-12-15' }),
  )

afterEach(() => {
  vi.useRealTimers()
})

describe('saving orders', () => {
  it('creates an open order with its deposit, and nothing in the cash book', async () => {
    const id = await createOrder(db, newOrder(), 'app')
    const order = await load(id)

    expect(order.status).toBe('open')
    expect(order.payments).toMatchObject([
      { amountCents: 5000, paidOn: '2026-12-10', kind: 'deposit', source: 'app' },
    ])
    expect(await salesOf(id)).toEqual([])

    const unpaid = await createOrder(db, newOrder({ deposit: undefined }), 'app')
    expect((await load(unpaid)).payments).toEqual([])
  })

  it('books exactly one sale with the total received, even if completed again', async () => {
    const id = await createOrder(db, newOrder(), 'app')
    await completeWithFinal(id)
    await expect(completeWithFinal(id)).rejects.toThrow(new OrderError('invalid_status'))

    expect((await load(id)).status).toBe('completed')
    expect((await load(id)).payments).toHaveLength(2)
    expect(await salesOf(id)).toMatchObject([
      {
        type: 'income',
        kind: 'sale',
        category: 'sale',
        amountCents: 18000,
        occurredOn: '2026-12-15',
        description: 'Bolo fictício',
        source: 'system',
      },
    ])
  })

  it('books one sale and one final payment for two concurrent completions', async () => {
    const id = await createOrder(db, newOrder(), 'app')
    const results = await Promise.allSettled([completeWithFinal(id), completeWithFinal(id)])

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const [loser] = results.filter((r) => r.status === 'rejected')
    expect(loser?.reason).toBeInstanceOf(OrderError)
    expect(['conflict', 'invalid_status']).toContain(loser?.reason.code)

    expect((await load(id)).payments.map((p) => p.kind).sort()).toEqual(['deposit', 'final'])
    expect(await salesOf(id)).toMatchObject([{ amountCents: 18000 }])
  })

  // The second batch of changeOrder is the write, so another request is slipped in right before it.
  function racing(other: () => Promise<void>): Db {
    let batches = 0
    return new Proxy(db, {
      get(target, property) {
        if (property !== 'batch') return Reflect.get(target, property)
        return async (queries: Parameters<Db['batch']>[0]) => {
          batches += 1
          if (batches === 2) await other()
          return target.batch(queries)
        }
      },
    })
  }

  it.each([
    [
      'a payment',
      (id: string) =>
        changeOrder(db, id, 'whatsapp', (order) =>
          registerPayment(order, { amountCents: 2000, paidOn: '2026-12-15' }),
        ),
      'open',
      [2000, 5000],
    ],
    [
      'a cancellation',
      (id: string) => changeOrder(db, id, 'whatsapp', (order) => cancel(order, NOW)),
      'cancelled',
      [5000],
    ],
  ])('saves nothing of a completion that lost to %s', async (_, other, status, amounts) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW) // Frozen: every write happens in the same millisecond.
    const id = await createOrder(db, newOrder(), 'app')

    await expect(
      completeWithFinal(
        id,
        racing(() => other(id)),
      ),
    ).rejects.toThrow(new OrderError('conflict'))

    const order = await load(id)
    expect(order.status).toBe(status)
    expect(order.completedAt).toBeNull()
    expect(order.deliveredAt).toBeNull()
    expect(order.payments.map((p) => p.amountCents).sort()).toEqual(amounts)
    expect(await salesOf(id)).toEqual([])
  })

  it('cancels keeping the deposit, without touching the cash book', async () => {
    const id = await createOrder(db, newOrder(), 'app')
    const before = await db.select().from(ledgerEntries)
    await changeOrder(db, id, 'app', (order) => cancel(order, NOW))

    const order = await load(id)
    expect(order).toMatchObject({ status: 'cancelled', cancelledAt: NOW.toISOString() })
    expect(order.payments).toHaveLength(1)
    expect(await db.select().from(ledgerEntries)).toEqual(before)
  })

  it('refuses a repeated customer name and leaves nothing behind', async () => {
    await createOrder(db, newOrder({ customer: { name: 'Carla Teste', phone: newPhone() } }), 'app')
    const count = async () => [
      (await db.select().from(customers)).length,
      (await db.select().from(orders)).length,
      (await db.select().from(orderPayments)).length,
    ]
    const before = await count()

    // Parsed like a route would: the schema evens out the spaces, the database ignores the case.
    const repeated = createOrderSchema.parse(
      newOrder({ customer: { name: ' carla  TESTE ', phone: newPhone() } }),
    )
    await expect(createOrder(db, repeated, 'app')).rejects.toThrow(
      new OrderError('customer_name_taken'),
    )
    expect(await count()).toEqual(before)
  })

  it('asks for the phone a customer is missing, and never replaces a saved one', async () => {
    const id = ulid()
    await db.insert(customers).values({ id, name: 'Cliente Sem Número' })
    const phone = newPhone()
    const savedPhone = async () =>
      (await db.select().from(customers).where(eq(customers.id, id)))[0]?.phone

    await expect(createOrder(db, newOrder({ customer: { id } }), 'app')).rejects.toThrow(
      new OrderError('customer_phone_required'),
    )
    await createOrder(db, newOrder({ customer: { id, phone } }), 'app')
    expect(await savedPhone()).toBe(phone)
    await createOrder(db, newOrder({ customer: { id, phone: newPhone() } }), 'app')
    expect(await savedPhone()).toBe(phone)
  })
})

/** What a month adds up to in the cash book: reversals subtract. */
const signedSum = (entries: (typeof ledgerEntries.$inferSelect)[], month: string) =>
  entries
    .filter((e) => e.occurredOn.startsWith(month))
    .reduce((sum, e) => sum + (e.kind === 'reversal' ? -e.amountCents : e.amountCents), 0)

async function completedOrder() {
  const id = await createOrder(db, newOrder(), 'app')
  await completeWithFinal(id)
  return id
}

async function paymentOf(id: string, kind: 'deposit' | 'final') {
  const payment = (await load(id)).payments.find((p) => p.kind === kind)
  if (!payment) throw new Error(`expected a ${kind} payment`)
  return { id: payment.id, paidOn: payment.paidOn }
}

const correctFinal = async (id: string, amountCents: number) => {
  const final = await paymentOf(id, 'final')
  await changeOrder(db, id, 'app', (order) => correctPayments(order, [{ ...final, amountCents }]))
}

describe('correcting a completed order', () => {
  it('reverses the current sale on each correction, keeping the original date', async () => {
    const id = await completedOrder()
    const [first] = await salesOf(id)

    await correctFinal(id, 12000) // 180 -> 170
    const afterOne = await salesOf(id)
    expect(afterOne.map((e) => [e.kind, e.amountCents, e.occurredOn]).sort()).toEqual([
      ['reversal', 18000, '2026-12-15'],
      ['sale', 17000, '2026-12-15'],
      ['sale', 18000, '2026-12-15'],
    ])
    expect(afterOne.find((e) => e.kind === 'reversal')?.reversesId).toBe(first?.id)
    expect(signedSum(afterOne, '2026-12')).toBe(17000)

    await correctFinal(id, 11000) // 170 -> 160
    const entries = await salesOf(id)
    const second = entries.find((e) => e.kind === 'sale' && e.amountCents === 17000)
    expect(
      entries
        .filter((e) => e.kind === 'reversal')
        .map((e) => e.reversesId)
        .sort(),
    ).toEqual([first?.id, second?.id].sort())
    expect(entries).toHaveLength(5)
    expect(signedSum(entries, '2026-12')).toBe(16000)
    expect((await load(id)).status).toBe('completed')
  })

  it('removes a payment and leaves the cash book alone when the total is the same', async () => {
    const id = await completedOrder()
    const before = await salesOf(id)
    const deposit = await paymentOf(id, 'deposit')
    const final = await paymentOf(id, 'final')

    await changeOrder(db, id, 'app', (order) =>
      correctPayments(order, [
        { id: deposit.id, remove: true },
        { ...final, amountCents: 18000 },
      ]),
    )

    expect((await load(id)).payments).toMatchObject([{ id: final.id, amountCents: 18000 }])
    expect(await salesOf(id)).toEqual(before)
  })

  it('counts exactly one sale after reopening and completing again', async () => {
    const id = await completedOrder()

    await changeOrder(db, id, 'app', (order) => reopen(order))
    expect(await load(id)).toMatchObject({ status: 'delivered', completedAt: null })
    expect(signedSum(await salesOf(id), '2026-12')).toBe(0)

    // Paid for real in January, with 10 more.
    await changeOrder(db, id, 'app', (order) =>
      complete(order, new Date('2027-01-05T15:00:00.000Z'), {
        amountCents: 1000,
        paidOn: '2027-01-05',
      }),
    )
    const entries = await salesOf(id)
    expect(entries).toHaveLength(3)
    expect(signedSum(entries, '2026-12')).toBe(0)
    expect(signedSum(entries, '2027-01')).toBe(19000)
    expect((await load(id)).sale).toMatchObject({ amountCents: 19000, occurredOn: '2027-01-05' })
  })
})

describe('editing an order', () => {
  const editOrder = (id: string, details: UpdateOrder) =>
    changeOrder(db, id, 'app', (order) => edit(order, details))

  it('moves the order to a new customer, along with the other details', async () => {
    const id = await createOrder(db, newOrder(), 'app')
    const name = `Cliente Nova ${crypto.randomUUID()}`
    await editOrder(id, { customer: { name, phone: newPhone() }, description: 'Torta fictícia' })

    const order = await load(id)
    expect(order).toMatchObject({ status: 'open', description: 'Torta fictícia' })
    const [customer] = await db.select().from(customers).where(eq(customers.id, order.customerId))
    expect(customer?.name).toBe(name)
  })

  it('saves nothing when the new customer repeats a name', async () => {
    await createOrder(db, newOrder({ customer: { name: 'Bruna Teste', phone: newPhone() } }), 'app')
    const id = await createOrder(db, newOrder(), 'app')
    const before = await load(id)
    const customersBefore = await db.select().from(customers)

    const details = updateOrderSchema.parse({
      customer: { name: ' bruna  TESTE ', phone: newPhone() },
      description: 'Torta fictícia',
    })
    await expect(editOrder(id, details)).rejects.toThrow(new OrderError('customer_name_taken'))

    expect(await load(id)).toEqual(before)
    expect(await db.select().from(customers)).toEqual(customersBefore)
  })
})
