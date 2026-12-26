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
    waMessageId: `wamid.fake-${uid()}`,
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

  it('stores created_at in UTC when São Paulo is still in the previous month', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T02:30:00.000Z')) // 30/11 23:30 in São Paulo
    const customer = await newCustomer()
    const message = first(await db.insert(processedMessages).values({ id: uid() }).returning())

    expect(customer.createdAt).toBe('2026-12-01T02:30:00.000Z')
    expect(message.createdAt).toBe('2026-12-01T02:30:00.000Z')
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

  it.each(['ledger_entries', 'processed_messages'])('%s has no updated_at', async (table) => {
    const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>()
    const names = results.map((column) => column.name)
    expect(names).toContain('created_at')
    expect(names).not.toContain('updated_at')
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

  it('refuses to delete a customer with orders', async () => {
    const order = await newOrder()
    const query = db.delete(customers).where(eq(customers.id, order.customerId))
    expect(await refusal(query)).toContain(FK_FAILED)
  })

  it('refuses to delete an order with payments or cash-book entries', async () => {
    const paid = await newOrder()
    await db.insert(orderPayments).values(paymentRow(paid.id))
    const sold = await newOrder()
    await newEntry(saleEntry(sold.id))

    for (const { id } of [paid, sold]) {
      expect(await refusal(db.delete(orders).where(eq(orders.id, id)))).toContain(FK_FAILED)
    }
  })
})

describe('allowed values', () => {
  it.each(['morning', 'afternoon', 'evening'])('accepts due_period %s', async (duePeriod) => {
    await expect(newOrder({ duePeriod })).resolves.toMatchObject({ duePeriod })
  })

  it.each(['open', 'delivered', 'completed', 'cancelled'])(
    'accepts order status %s',
    async (status) => {
      await expect(newOrder({ status })).resolves.toMatchObject({ status })
    },
  )

  it.each(['deposit', 'partial', 'final'])('accepts payment kind %s', async (kind) => {
    const order = await newOrder()
    const query = db.insert(orderPayments).values(paymentRow(order.id, { kind }))
    expect(await refusal(query)).toBe('ACCEPTED')
  })

  it.each(['whatsapp', 'app'])('accepts source %s everywhere', async (source) => {
    const order = await newOrder({ source })
    const payment = db.insert(orderPayments).values(paymentRow(order.id, { source }))
    expect(await refusal(payment)).toBe('ACCEPTED')
    expect(await refusal(insertEntry({ source }))).toBe('ACCEPTED')
  })

  it.each([
    ['duePeriod', 'night', 'orders_due_period_check'],
    ['status', 'pending', 'orders_status_check'],
    ['status', 'Open', 'orders_status_check'],
    ['source', 'system', 'orders_source_check'],
  ])('refuses order %s = %s', async (column, value, constraint) => {
    expect(await refusal(newOrder({ [column]: value }))).toContain(checkFailed(constraint))
  })

  it.each([
    ['kind', 'refund', 'order_payments_kind_check'],
    ['source', 'system', 'order_payments_source_check'],
  ])('refuses payment %s = %s', async (column, value, constraint) => {
    const order = await newOrder()
    const query = db.insert(orderPayments).values(paymentRow(order.id, { [column]: value }))
    expect(await refusal(query)).toContain(checkFailed(constraint))
  })

  it.each([
    ['kind', 'adjustment', 'ledger_entries_kind_check'],
    ['source', 'email', 'ledger_entries_source_check'],
  ])('refuses entry %s = %s', async (column, value, constraint) => {
    expect(await refusal(insertEntry({ [column]: value }))).toContain(checkFailed(constraint))
  })

  it.each(['pending', 'confirmed', 'discarded', 'expired'])(
    'accepts pending action status %s',
    async (status) => {
      const query = db.insert(pendingActions).values(pendingRow({ status }))
      expect(await refusal(query)).toBe('ACCEPTED')
    },
  )

  it('refuses an unknown pending action status', async () => {
    const query = db.insert(pendingActions).values(pendingRow({ status: 'done' }))
    expect(await refusal(query)).toContain(checkFailed('pending_actions_status_check'))
  })
})

describe('money in integer cents above zero', () => {
  const payment = async (amountCents: unknown) => {
    const order = await newOrder()
    return refusal(db.insert(orderPayments).values(paymentRow(order.id, { amountCents })))
  }

  it.each([1, 18000, 100_000_000])('accepts %s', async (amountCents) => {
    expect(await payment(amountCents)).toBe('ACCEPTED')
    expect(await refusal(insertEntry({ amountCents }))).toBe('ACCEPTED')
  })

  it.each([0, -1, -18000, 0.5, 90.5, 'abc', '90.5'])('refuses %s', async (amountCents) => {
    expect(await payment(amountCents)).toContain(checkFailed('order_payments_amount_cents_check'))
    expect(await refusal(insertEntry({ amountCents }))).toContain(
      checkFailed('ledger_entries_amount_cents_check'),
    )
  })
})

describe('calendar dates are real YYYY-MM-DD days', () => {
  const inserts: [string, string, (date: string) => Promise<string>][] = [
    ['orders.due_date', 'orders_due_date_check', (dueDate) => refusal(newOrder({ dueDate }))],
    [
      'order_payments.paid_on',
      'order_payments_paid_on_check',
      async (paidOn) => {
        const order = await newOrder()
        return refusal(db.insert(orderPayments).values(paymentRow(order.id, { paidOn })))
      },
    ],
    [
      'ledger_entries.occurred_on',
      'ledger_entries_occurred_on_check',
      (occurredOn) => refusal(insertEntry({ occurredOn })),
    ],
  ]

  describe.each(inserts)('%s', (_, constraint, insert) => {
    it.each(['2026-01-31', '2026-02-01', '2026-12-31', '2027-01-01', '2028-02-29'])(
      'accepts %s',
      async (date) => {
        expect(await insert(date)).toBe('ACCEPTED')
      },
    )

    // SQLite itself rejects date('now') inside a CHECK, before the constraint is evaluated.
    it('refuses "now"', async () => {
      expect(await insert('now')).toContain('non-deterministic use of date() in a CHECK')
    })

    it.each([
      '2026-02-29',
      '2026-02-30',
      '2026-04-31',
      '2026-13-01',
      '2026-00-10',
      '2026-12-00',
      '2026-12-32',
      '2026-1-5',
      '15/12/2026',
      '20261215',
      '2026-12-15T00:00:00Z',
      '2026-12-15 ',
      'today',
      '',
    ])('refuses "%s"', async (date) => {
      expect(await insert(date)).toContain(checkFailed(constraint))
    })
  })
})

describe('required columns', () => {
  it.each([
    ['customers.name', () => newCustomer({ name: null })],
    ['orders.due_date', () => newOrder({ dueDate: null })],
    ['orders.description', () => newOrder({ description: null })],
    ['ledger_entries.occurred_on', () => insertEntry({ occurredOn: null })],
    ['ledger_entries.amount_cents', () => insertEntry({ amountCents: null })],
    [
      'pending_actions.expires_at',
      () => db.insert(pendingActions).values(pendingRow({ expiresAt: null })),
    ],
    [
      'pending_actions.wa_message_id',
      () => db.insert(pendingActions).values(pendingRow({ waMessageId: null })),
    ],
  ])('refuses a null %s', async (column, query) => {
    expect(await refusal(query())).toContain(`NOT NULL constraint failed: ${column}`)
  })
})

describe('customer name', () => {
  it.each([
    ['Carla Teste', 'Carla Teste'],
    ['Bruna Teste', 'BRUNA teste'],
    ['Érica Conceição', 'éRICA CONCEIÇÃO'],
    ['Diana Teste', ' Diana Teste '],
  ])('refuses "%s" and then "%s"', async (name, repeated) => {
    await newCustomer({ name })
    expect(await refusal(newCustomer({ name: repeated }))).toContain('customers_name_unique')
  })

  it('refuses renaming a customer to a name in use', async () => {
    await newCustomer({ name: 'Elisa Teste' })
    const other = await newCustomer({ name: 'Fabiana Teste' })
    const rename = db
      .update(customers)
      .set({ name: 'elisa teste' })
      .where(eq(customers.id, other.id))
    expect(await refusal(rename)).toContain('customers_name_unique')
  })

  it('allows names that only share a part', async () => {
    await newCustomer({ name: 'Gabi' })
    await expect(newCustomer({ name: 'Gabi Souza' })).resolves.toMatchObject({ name: 'Gabi Souza' })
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
  it('allows several customers without a phone', async () => {
    await newCustomer({ phone: null })
    await expect(newCustomer({ phone: null })).resolves.toMatchObject({ phone: null })
  })

  it('refuses a repeated phone', async () => {
    const phone = '+5500900000001'
    await newCustomer({ phone })
    expect(await refusal(newCustomer({ phone }))).toContain(
      'UNIQUE constraint failed: customers.phone',
    )
  })
})

describe('order payments', () => {
  it('can be corrected or removed, since they are not in the cash book', async () => {
    const order = await newOrder()
    const id = uid()
    await db.insert(orderPayments).values(paymentRow(order.id, { id }))

    const updated = first(
      await db
        .update(orderPayments)
        .set({ amountCents: 4000 })
        .where(eq(orderPayments.id, id))
        .returning(),
    )
    expect(updated.amountCents).toBe(4000)
    expect(await refusal(db.delete(orderPayments).where(eq(orderPayments.id, id)))).toBe('ACCEPTED')
  })
})

describe('category and type', () => {
  it.each(['ingredients', 'packaging', 'gas_energy', 'delivery', 'equipment', 'other'])(
    'accepts business expense %s',
    async (category) => {
      expect(await refusal(insertEntry({ category }))).toBe('ACCEPTED')
    },
  )

  it('accepts a personal expense', async () => {
    const entry = await newEntry({ category: 'personal', isPersonal: true })
    expect(entry.isPersonal).toBe(true)
  })

  it('accepts other income', async () => {
    expect(await refusal(insertEntry({ type: 'income', category: 'other' }))).toBe('ACCEPTED')
  })

  it.each([
    ['income', 'ingredients', false],
    ['income', 'personal', true],
    ['expense', 'sale', false],
    ['expense', 'rent', false],
    ['transfer', 'other', false],
  ])('refuses %s with category %s', async (type, category, isPersonal) => {
    // A sale category is given its order and kind so only type/category is wrong.
    const extra = category === 'sale' ? { kind: 'sale', orderId: (await newOrder()).id } : {}
    const message = await refusal(insertEntry({ type, category, isPersonal, ...extra }))
    expect(message).toContain(checkFailed('ledger_entries_category_check'))
  })

  it.each([
    ['expense', 'personal', false],
    ['expense', 'ingredients', true],
    ['expense', 'other', true],
    ['income', 'other', true],
  ])('refuses %s %s with is_personal = %s', async (type, category, isPersonal) => {
    const message = await refusal(insertEntry({ type, category, isPersonal }))
    expect(message).toContain(checkFailed('ledger_entries_personal_check'))
  })

  it('refuses an is_personal that is not a boolean', async () => {
    const query = env.DB.prepare(
      `INSERT INTO ledger_entries (id, type, kind, amount_cents, occurred_on, category, description, is_personal, source, created_at)
       VALUES (?, 'expense', 'regular', 100, '2026-12-10', 'personal', 'x', 2, 'app', '2026-12-10T12:00:00.000Z')`,
    )
      .bind(uid())
      .run()
    expect(await refusal(query)).toContain(checkFailed('ledger_entries_personal_check'))
  })
})

describe('sales', () => {
  it('accepts a sale that points to its order', async () => {
    const order = await newOrder()
    expect(await refusal(insertEntry(saleEntry(order.id)))).toBe('ACCEPTED')
  })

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

  it.each([
    ['amountCents', 1],
    ['occurredOn', '2026-11-30'],
    ['description', 'outra'],
    ['amountCents', 8250], // same value: still an UPDATE
  ])('refuses updating %s to %s', async (column, value) => {
    const entry = await newEntry()
    const query = db
      .update(ledgerEntries)
      .set({ [column]: value })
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

  it('refuses an upsert that would edit an entry', async () => {
    const entry = await newEntry()
    const query = insertEntry({ id: entry.id, amountCents: 1 }).onConflictDoUpdate({
      target: ledgerEntries.id,
      set: { amountCents: 1 },
    })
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
  it('refuses a repeated wa_message_id', async () => {
    const waMessageId = 'wamid.fake-repeated'
    await db.insert(pendingActions).values(pendingRow({ waMessageId }))
    const query = db.insert(pendingActions).values(pendingRow({ waMessageId }))
    expect(await refusal(query)).toContain(
      'UNIQUE constraint failed: pending_actions.wa_message_id',
    )
  })

  it('refuses a repeated processed message id', async () => {
    const id = 'wamid.fake-processed'
    await db.insert(processedMessages).values({ id })
    expect(await refusal(db.insert(processedMessages).values({ id }))).toContain(
      'UNIQUE constraint failed: processed_messages.id',
    )
  })
})
