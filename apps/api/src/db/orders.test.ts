// Saving the order rules against a real local D1: atomicity and the cash book.
import { env } from 'cloudflare:workers'
import { type CreateOrder, createOrderSchema } from '@studio-am/shared'
import { eq } from 'drizzle-orm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cancel, complete, OrderError, registerPayment } from '../domain/orders'
import { createDb, type Db } from './client'
import { changeOrder, createOrder, findOrder, type OrderWithPayments } from './orders'
import { customers, ledgerEntries, orderPayments, orders } from './schema'

const db = createDb(env.DB)

const NOW = new Date('2026-12-15T15:00:00.000Z')

const newOrder = (o: Partial<CreateOrder> = {}): CreateOrder => ({
  customer: { name: `Cliente Fictício ${crypto.randomUUID()}` },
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
    await createOrder(db, newOrder({ customer: { name: 'Carla Teste' } }), 'app')
    const count = async () => [
      (await db.select().from(customers)).length,
      (await db.select().from(orders)).length,
      (await db.select().from(orderPayments)).length,
    ]
    const before = await count()

    // Parsed like a route would: the schema evens out the spaces, the database ignores the case.
    const repeated = createOrderSchema.parse(newOrder({ customer: { name: ' carla  TESTE ' } }))
    await expect(createOrder(db, repeated, 'app')).rejects.toThrow(
      new OrderError('customer_name_taken'),
    )
    expect(await count()).toEqual(before)
  })
})
