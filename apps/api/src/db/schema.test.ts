// What the database itself accepts and refuses (docs/03-data-model.md).
// Rules that span rows belong to domain/ and are not tested here.
import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDb } from './client'
import {
  customers,
  ledgerEntries,
  nameKey,
  orderPayments,
  orders,
  pendingActions,
  processedMessages,
} from './schema'

const db = createDb(env.DB)

const UTC_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/

const uid = () => crypto.randomUUID()

function first<T>(rows: T[]): T {
  const [row] = rows
  if (row === undefined) throw new Error('expected a row')
  return row
}

/** Drizzle wraps the D1 error, so the constraint name may only show up in `cause`. */
async function refusal(query: PromiseLike<unknown>): Promise<string> {
  try {
    await query
  } catch (error) {
    const messages: string[] = []
    for (let e: unknown = error; e instanceof Error; e = e.cause) messages.push(e.message)
    return messages.join('\n')
  }
  return 'ACCEPTED'
}

const checkFailed = (name: string) => `CHECK constraint failed: ${name}`
const FK_FAILED = 'FOREIGN KEY constraint failed'
const APPEND_ONLY = 'ledger_entries is append-only'

// Row builders. `object` overrides let a test pass values that TypeScript forbids.
const customerRow = (o: object = {}) =>
  ({ id: uid(), name: `Cliente Fictício ${uid()}`, ...o }) as typeof customers.$inferInsert

async function newCustomer(o: object = {}) {
  return first(await db.insert(customers).values(customerRow(o)).returning())
}

const orderRow = (customerId: string, o: object = {}) =>
  ({
    id: uid(),
    customerId,
    description: 'Bolo fictício',
    dueDate: '2026-12-15',
    duePeriod: 'morning',
    source: 'app',
    ...o,
  }) as typeof orders.$inferInsert

async function newOrder(o: object = {}) {
  const customer = await newCustomer()
  return first(await db.insert(orders).values(orderRow(customer.id, o)).returning())
}

const paymentRow = (orderId: string, o: object = {}) =>
  ({
    id: uid(),
    orderId,
    amountCents: 5000,
    paidOn: '2026-12-10',
    kind: 'deposit',
    source: 'app',
    ...o,
  }) as typeof orderPayments.$inferInsert

const entryRow = (o: object = {}) =>
  ({
    id: uid(),
    type: 'expense',
    kind: 'regular',
    amountCents: 8250,
    occurredOn: '2026-12-10',
    category: 'ingredients',
    description: 'Compra fictícia',
    source: 'app',
    ...o,
  }) as typeof ledgerEntries.$inferInsert

const insertEntry = (o: object = {}) => db.insert(ledgerEntries).values(entryRow(o))

async function newEntry(o: object = {}) {
  return first(await insertEntry(o).returning())
}

const saleEntry = (orderId: string | null, o: object = {}) => ({
  type: 'income',
  kind: 'sale',
  category: 'sale',
  orderId,
  source: 'system',
  ...o,
})

const pendingRow = (o: object = {}) =>
  ({
    id: uid(),
    intent: 'create_order',
    payload: { description: 'Bolo fictício' },
    chatId: 900000001,
    questionId: 'question-1',
    messageId: `telegram:fake-${uid()}`,
    expiresAt: '2026-12-11T12:00:00.000Z',
    ...o,
  }) as typeof pendingActions.$inferInsert

afterEach(() => {
  vi.useRealTimers()
})

describe('defaults', () => {
  it('generates a ULID and UTC timestamps, and starts orders as open', async () => {
    const customer = await newCustomer({ id: undefined })
    const order = await newOrder({ id: undefined })
    const payment = first(
      await db
        .insert(orderPayments)
        .values(paymentRow(order.id, { id: undefined }))
        .returning(),
    )
    const entry = await newEntry({ id: undefined })
    const action = first(
      await db
        .insert(pendingActions)
        .values(pendingRow({ id: undefined }))
        .returning(),
    )

    for (const row of [customer, order, payment, action]) {
      expect(row.id).toMatch(ULID)
      expect(row.createdAt).toMatch(UTC_ISO)
      expect(row.updatedAt).toMatch(UTC_ISO)
    }
    expect(entry.id).toMatch(ULID)
    expect(entry.createdAt).toMatch(UTC_ISO)
    expect(entry.isPersonal).toBe(false)
    expect(order.status).toBe('open')
    expect(action.status).toBe('pending')
  })

  it('moves updated_at, not created_at, on update', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T10:00:00.000Z'))
    const order = await newOrder()
    vi.setSystemTime(new Date('2026-12-02T10:00:00.000Z'))
    const updated = first(
      await db
        .update(orders)
        .set({ status: 'delivered' })
        .where(eq(orders.id, order.id))
        .returning(),
    )

    expect(updated.createdAt).toBe('2026-12-01T10:00:00.000Z')
    expect(updated.updatedAt).toBe('2026-12-02T10:00:00.000Z')
  })
})

describe('foreign keys', () => {
  it.each([
    ['order without a customer row', () => db.insert(orders).values(orderRow(uid()))],
    ['payment without an order row', () => db.insert(orderPayments).values(paymentRow(uid()))],
    ['sale without an order row', () => insertEntry(saleEntry(uid()))],
    ['reversal of a missing entry', () => insertEntry({ kind: 'reversal', reversesId: uid() })],
  ])('refuses %s', async (_, query) => {
    expect(await refusal(query())).toContain(FK_FAILED)
  })
})

// Allowed values come from the shared constants, so one refusal per CHECK is enough.
describe('CHECK constraints', () => {
  const payment = async (o: object) => {
    const order = await newOrder()
    return db.insert(orderPayments).values(paymentRow(order.id, o))
  }

  it.each([
    ['orders_due_period_check', () => newOrder({ duePeriod: 'night' })],
    ['orders_status_check', () => newOrder({ status: 'pending' })],
    ['orders_source_check', () => newOrder({ source: 'system' })],
    ['orders_due_date_check', () => newOrder({ dueDate: '2026-02-30' })],
    ['order_payments_kind_check', () => payment({ kind: 'refund' })],
    ['order_payments_source_check', () => payment({ source: 'system' })],
    ['order_payments_paid_on_check', () => payment({ paidOn: '2026-12-15T00:00:00Z' })],
    ['ledger_entries_kind_check', () => insertEntry({ kind: 'adjustment' })],
    ['ledger_entries_source_check', () => insertEntry({ source: 'email' })],
    ['ledger_entries_occurred_on_check', () => insertEntry({ occurredOn: '15/12/2026' })],
    [
      'pending_actions_status_check',
      () => db.insert(pendingActions).values(pendingRow({ status: 'done' })),
    ],
  ])('%s', async (constraint, query) => {
    expect(await refusal(query())).toContain(checkFailed(constraint))
  })

  it.each([0, -1, 90.5])('refuses %s as cents', async (amountCents) => {
    expect(await refusal(payment({ amountCents }))).toContain(
      checkFailed('order_payments_amount_cents_check'),
    )
    expect(await refusal(insertEntry({ amountCents }))).toContain(
      checkFailed('ledger_entries_amount_cents_check'),
    )
  })
})

describe('customer name', () => {
  it.each([
    ['Bruna Teste', 'BRUNA teste'],
    ['Érica Conceição', 'éRICA CONCEIÇÃO'],
    ['Diana Teste', ' Diana Teste '],
  ])('refuses "%s" and then "%s"', async (name, repeated) => {
    await newCustomer({ name })
    expect(await refusal(newCustomer({ name: repeated }))).toContain('customers_name_unique')
  })

  it('finds a customer whatever the case', async () => {
    const { id } = await newCustomer({ name: 'Ângela Teste' })
    const found = await db
      .select()
      .from(customers)
      .where(eq(nameKey(customers.name), nameKey('âNGELA TESTE')))
    expect(found.map((customer) => customer.id)).toEqual([id])
  })
})

describe('customer phone', () => {
  it('refuses a repeated phone', async () => {
    const phone = '+5500900000001'
    await newCustomer({ phone })
    expect(await refusal(newCustomer({ phone }))).toContain(
      'UNIQUE constraint failed: customers.phone',
    )
  })
})

describe('category and type', () => {
  it('accepts other income', async () => {
    expect(await refusal(insertEntry({ type: 'income', category: 'other' }))).toBe('ACCEPTED')
  })

  it.each([
    ['income', 'ingredients', false],
    ['expense', 'sale', false],
  ])('refuses %s with category %s', async (type, category, isPersonal) => {
    // A sale category is given its order and kind so only type/category is wrong.
    const extra = category === 'sale' ? { kind: 'sale', orderId: (await newOrder()).id } : {}
    const message = await refusal(insertEntry({ type, category, isPersonal, ...extra }))
    expect(message).toContain(checkFailed('ledger_entries_category_check'))
  })

  it.each([
    ['expense', 'personal', false],
    ['expense', 'ingredients', true],
  ])('refuses %s %s with is_personal = %s', async (type, category, isPersonal) => {
    const message = await refusal(insertEntry({ type, category, isPersonal }))
    expect(message).toContain(checkFailed('ledger_entries_personal_check'))
  })
})

describe('sales', () => {
  it('refuses a sale without an order', async () => {
    const message = await refusal(insertEntry(saleEntry(null)))
    expect(message).toContain(checkFailed('ledger_entries_sale_check'))
  })

  it.each([
    ['a regular entry in the sale category', { kind: 'regular' }],
    ['a sale entry in the other category', { category: 'other' }],
  ])('refuses %s', async (_, overrides) => {
    const order = await newOrder()
    const message = await refusal(insertEntry(saleEntry(order.id, overrides)))
    expect(message).toContain(checkFailed('ledger_entries_sale_check'))
  })
})

describe('reversals', () => {
  const reversalOf = (original: typeof ledgerEntries.$inferSelect, o: object = {}) => {
    const { id: _id, createdAt: _createdAt, ...copied } = original
    return { ...copied, kind: 'reversal', reversesId: original.id, ...o }
  }

  it('accepts the reversal of an expense and of a personal expense', async () => {
    for (const overrides of [{}, { category: 'personal', isPersonal: true }]) {
      const original = await newEntry(overrides)
      expect(await refusal(insertEntry(reversalOf(original)))).toBe('ACCEPTED')
    }
  })

  it('accepts the reversal of a sale, then a new sale for the same order and date', async () => {
    const order = await newOrder()
    const original = await newEntry(saleEntry(order.id, { amountCents: 18000 }))
    expect(await refusal(insertEntry(reversalOf(original)))).toBe('ACCEPTED')
    expect(await refusal(insertEntry(saleEntry(order.id, { amountCents: 17000 })))).toBe('ACCEPTED')
  })

  it('refuses the reversal of a sale that drops the order', async () => {
    const order = await newOrder()
    const original = await newEntry(saleEntry(order.id))
    const message = await refusal(insertEntry(reversalOf(original, { orderId: null })))
    expect(message).toContain(checkFailed('ledger_entries_sale_check'))
  })

  it('refuses a second reversal of the same entry', async () => {
    const original = await newEntry()
    await newEntry(reversalOf(original))
    expect(await refusal(insertEntry(reversalOf(original)))).toContain(APPEND_ONLY)
  })

  it('refuses a reversal that points to nothing', async () => {
    const message = await refusal(insertEntry({ kind: 'reversal' }))
    expect(message).toContain(checkFailed('ledger_entries_reversal_check'))
  })

  it('refuses a regular entry that points to another', async () => {
    const original = await newEntry()
    const message = await refusal(insertEntry({ reversesId: original.id }))
    expect(message).toContain(checkFailed('ledger_entries_reversal_check'))
  })
})

describe('cash book is append-only', () => {
  const find = (id: string) => db.select().from(ledgerEntries).where(eq(ledgerEntries.id, id))

  it('refuses updating an entry', async () => {
    const entry = await newEntry()
    const query = db
      .update(ledgerEntries)
      .set({ amountCents: 1 })
      .where(eq(ledgerEntries.id, entry.id))
    expect(await refusal(query)).toContain(APPEND_ONLY)
    expect(await find(entry.id)).toEqual([entry])
  })

  it('refuses deleting an entry', async () => {
    const entry = await newEntry()
    const query = db.delete(ledgerEntries).where(eq(ledgerEntries.id, entry.id))
    expect(await refusal(query)).toContain(APPEND_ONLY)
    expect(await find(entry.id)).toEqual([entry])
  })

  const replaceInto = (id: string, reversesId: string | null) =>
    env.DB.prepare(
      `INSERT OR REPLACE INTO ledger_entries (id, type, kind, amount_cents, occurred_on, category, description, reverses_id, source, created_at)
       VALUES (?, 'expense', ?, 1, '2026-12-10', 'ingredients', 'trocada', ?, 'app', '2026-12-10T12:00:00.000Z')`,
    )
      .bind(id, reversesId === null ? 'regular' : 'reversal', reversesId)
      .run()

  // REPLACE deletes the old row, and SQLite skips delete triggers for it by default.
  it('refuses INSERT OR REPLACE over an existing entry', async () => {
    const entry = await newEntry()
    await refusal(replaceInto(entry.id, null))
    expect(await find(entry.id)).toEqual([entry])
  })

  it('refuses INSERT OR REPLACE over an existing reversal', async () => {
    const original = await newEntry()
    const reversal = await newEntry({ kind: 'reversal', reversesId: original.id })
    await refusal(replaceInto(uid(), original.id))
    expect(await find(reversal.id)).toEqual([reversal])
  })

  // Tables with a text key still have a hidden unique rowid, which REPLACE also honours.
  it('refuses INSERT OR REPLACE over an existing rowid', async () => {
    const entry = await newEntry()
    const query = env.DB.prepare(
      `INSERT OR REPLACE INTO ledger_entries (rowid, id, type, kind, amount_cents, occurred_on, category, description, source, created_at)
       SELECT rowid, ?, type, kind, 1, occurred_on, category, 'trocada', source, created_at FROM ledger_entries WHERE id = ?`,
    ).bind(uid(), entry.id)
    expect(await refusal(query.run())).toContain(APPEND_ONLY)
    expect(await find(entry.id)).toEqual([entry])
  })
})

describe('idempotency', () => {
  it('refuses a repeated message_id', async () => {
    const messageId = 'telegram:fake-repeated'
    await db.insert(pendingActions).values(pendingRow({ messageId }))
    const query = db.insert(pendingActions).values(pendingRow({ messageId }))
    expect(await refusal(query)).toContain('UNIQUE constraint failed: pending_actions.message_id')
  })

  it('refuses a repeated processed message id', async () => {
    const id = 'telegram:fake-processed'
    await db.insert(processedMessages).values({ id })
    expect(await refusal(db.insert(processedMessages).values({ id }))).toContain(
      'UNIQUE constraint failed: processed_messages.id',
    )
  })
})
