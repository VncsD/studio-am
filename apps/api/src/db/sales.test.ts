// The dashboard figures against a real local D1, with the cash book written by the real order flows.
import { applyD1Migrations, reset } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import type { CreateOrder } from '@studio-am/shared'
import { ulid } from 'ulid'
import { beforeEach, describe, expect, it } from 'vitest'
import { cancel, complete, correctPayments, deliver, reopen } from '../domain/orders'
import { createDb } from './client'
import { changeOrder, createOrder, findOrder } from './orders'
import { salesSummary } from './sales'
import { customers, ledgerEntries } from './schema'

const db = createDb(env.DB)

// Cash-book entries cannot be deleted, so each test starts from a brand new database.
beforeEach(async () => {
  await reset()
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
})

let lastPhone = 900000200
const newCustomer = () => ({
  name: `Cliente Fictício ${++lastPhone}`,
  phone: `+5500${lastPhone}`,
})

const newOrder = (amountCents: number, o: Partial<CreateOrder> = {}) =>
  createOrder(
    db,
    {
      customer: newCustomer(),
      description: 'Bolo fictício',
      dueDate: '2026-12-15',
      duePeriod: 'morning',
      deposit: { amountCents, paidOn: '2025-01-10' },
      ...o,
    },
    'app',
  )

const completeAt = (id: string, at: string) =>
  changeOrder(db, id, 'app', (order) => complete(order, new Date(at)))

async function sale(amountCents: number, at: string) {
  const id = await newOrder(amountCents)
  await completeAt(id, at)
  return id
}

const correctTo = async (id: string, amountCents: number) => {
  const payment = (await findOrder(db, id))?.payments[0]
  if (!payment) throw new Error('expected a payment')
  await changeOrder(db, id, 'app', (order) =>
    correctPayments(order, [{ id: payment.id, amountCents, paidOn: payment.paidOn }]),
  )
}

describe('salesSummary', () => {
  it('is empty on an empty database', async () => {
    expect(await salesSummary(db)).toEqual({ months: [], customers: 0 })
  })

  it('adds up each month of each year, oldest first, leaving out months without sales', async () => {
    await sale(9000, '2027-01-10T15:00:00.000Z')
    await sale(18000, '2026-01-05T15:00:00.000Z')
    await sale(5000, '2026-03-20T15:00:00.000Z')
    await sale(7000, '2026-01-25T15:00:00.000Z')

    expect((await salesSummary(db)).months).toEqual([
      { month: '2026-01', sales: 2, amountCents: 25000 },
      { month: '2026-03', sales: 1, amountCents: 5000 },
      { month: '2027-01', sales: 1, amountCents: 9000 },
    ])
  })

  it('counts a sale corrected from 180 to 170 once, in its original month', async () => {
    const id = await sale(18000, '2026-05-10T15:00:00.000Z')
    await correctTo(id, 17000)

    expect((await salesSummary(db)).months).toEqual([
      { month: '2026-05', sales: 1, amountCents: 17000 },
    ])
  })

  it('drops a reopened order, and counts it in the month it is completed again', async () => {
    const id = await sale(18000, '2026-05-10T15:00:00.000Z')

    await changeOrder(db, id, 'app', reopen)
    expect((await salesSummary(db)).months).toEqual([])

    await completeAt(id, '2026-07-02T15:00:00.000Z')
    expect((await salesSummary(db)).months).toEqual([
      { month: '2026-07', sales: 1, amountCents: 18000 },
    ])
  })

  it('ignores deposits of unfinished orders and ledger entries that are not sales', async () => {
    const at = new Date('2026-05-10T15:00:00.000Z')
    await sale(18000, at.toISOString())
    await newOrder(1000)
    const delivered = await newOrder(2000)
    await changeOrder(db, delivered, 'app', (order) => deliver(order, at))
    const cancelled = await newOrder(3000)
    await changeOrder(db, cancelled, 'app', (order) => cancel(order, at))

    const entry = {
      id: ulid(),
      type: 'income' as const,
      kind: 'regular' as const,
      category: 'other' as const,
      amountCents: 4000,
      occurredOn: '2026-05-10',
      description: 'Lançamento fictício',
      source: 'app' as const,
    }
    await db.insert(ledgerEntries).values([
      entry,
      { ...entry, id: ulid(), kind: 'reversal', reversesId: entry.id },
      { ...entry, id: ulid(), amountCents: 600 },
      {
        ...entry,
        id: ulid(),
        type: 'expense',
        category: 'ingredients',
        occurredOn: '2026-06-01',
      },
      { ...entry, id: ulid(), type: 'expense', category: 'personal', isPersonal: true },
    ])

    expect((await salesSummary(db)).months).toEqual([
      { month: '2026-05', sales: 1, amountCents: 18000 },
    ])
  })

  it('puts a sale completed late on the last night of a month in the São Paulo month', async () => {
    // 01:30 UTC on January 1st, 2027: still December 31st, 2026, in São Paulo.
    await sale(18000, '2027-01-01T01:30:00.000Z')

    expect((await salesSummary(db)).months).toEqual([
      { month: '2026-12', sales: 1, amountCents: 18000 },
    ])
  })

  it('counts every registered customer once, with or without orders', async () => {
    const first = await findOrder(db, await newOrder(1000))
    if (!first) throw new Error('expected an order')
    await newOrder(2000, { customer: { id: first.customerId } })
    await db.insert(customers).values({ id: ulid(), ...newCustomer() })

    expect((await salesSummary(db)).customers).toBe(2)
  })
})
