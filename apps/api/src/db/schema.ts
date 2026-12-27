import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LEDGER_CATEGORIES,
  LEDGER_KINDS,
  LEDGER_SOURCES,
  LEDGER_TYPES,
  ORDER_STATUSES,
  PAYMENT_KINDS,
  PENDING_ACTION_STATUSES,
  PERIODS,
  SOURCES,
} from '@studio-am/shared'
import { type SQL, sql } from 'drizzle-orm'
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import { ulid } from 'ulid'
import type { Reply } from '../lib/telegram'

const now = () => new Date().toISOString()

// Functions, not objects: each table needs its own column instances.
const id = () => text('id').primaryKey().$defaultFn(ulid)
const createdAt = () => text('created_at').notNull().$defaultFn(now)
const updatedAt = () => text('updated_at').notNull().$defaultFn(now).$onUpdateFn(now)

// Drizzle's `enum` option only exists in TypeScript. These CHECKs make the database refuse bad data too.
const oneOf = (column: AnySQLiteColumn, values: readonly string[]): SQL =>
  sql`${column} IN (${sql.raw(values.map((value) => `'${value}'`).join(', '))})`

// SQLite stores 90.5 in an INTEGER column without complaining, hence the typeof().
const positiveCents = (column: AnySQLiteColumn): SQL =>
  sql`typeof(${column}) = 'integer' AND ${column} > 0`

// date() returns NULL for garbage and shifts days that do not exist (02-30 becomes 03-02).
// IS, unlike =, is false (not NULL) when one side is NULL, and a CHECK only fails on false.
const calendarDate = (column: AnySQLiteColumn): SQL => sql`${column} IS date(${column})`

/**
 * The form in which customer names are compared: "CARLA" and "Carla" are the same name.
 * SQLite's lower() only knows A-Z, so the accented capitals used in Portuguese are replaced first.
 * Use it on both sides when looking a customer up by name.
 */
export const nameKey = (name: AnySQLiteColumn | string): SQL =>
  sql`lower(${[...'ÁÀÂÃÉÊÍÓÔÕÚÜÇ'].reduce(
    (expression, letter) =>
      sql`replace(${expression}, ${sql.raw(`'${letter}'`)}, ${sql.raw(`'${letter.toLowerCase()}'`)})`,
    sql`trim(${name})`,
  )})`

export const customers = sqliteTable(
  'customers',
  {
    id: id(),
    /** Unique, ignoring case. */
    name: text('name').notNull(),
    /** E.164, e.g. +5548999998888 */
    phone: text('phone').unique(),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('customers_name_unique').on(nameKey(t.name))],
)

export const orders = sqliteTable(
  'orders',
  {
    id: id(),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id),
    description: text('description').notNull(),
    dueDate: text('due_date').notNull(),
    duePeriod: text('due_period', { enum: PERIODS }).notNull(),
    status: text('status', { enum: ORDER_STATUSES }).notNull().default('open'),
    deliveredAt: text('delivered_at'),
    completedAt: text('completed_at'),
    cancelledAt: text('cancelled_at'),
    source: text('source', { enum: SOURCES }).notNull(),
    rawMessage: text('raw_message'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('orders_customer_id_idx').on(t.customerId),
    index('orders_due_date_idx').on(t.dueDate),
    index('orders_status_idx').on(t.status),
    check('orders_due_date_check', calendarDate(t.dueDate)),
    check('orders_due_period_check', oneOf(t.duePeriod, PERIODS)),
    check('orders_status_check', oneOf(t.status, ORDER_STATUSES)),
    check('orders_source_check', oneOf(t.source, SOURCES)),
  ],
)

export const orderPayments = sqliteTable(
  'order_payments',
  {
    id: id(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id),
    amountCents: integer('amount_cents').notNull(),
    paidOn: text('paid_on').notNull(),
    kind: text('kind', { enum: PAYMENT_KINDS }).notNull(),
    source: text('source', { enum: SOURCES }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('order_payments_order_id_idx').on(t.orderId),
    check('order_payments_amount_cents_check', positiveCents(t.amountCents)),
    check('order_payments_paid_on_check', calendarDate(t.paidOn)),
    check('order_payments_kind_check', oneOf(t.kind, PAYMENT_KINDS)),
    check('order_payments_source_check', oneOf(t.source, SOURCES)),
  ],
)

/** Append-only: triggers in the migrations block changes to existing rows, so there is no updated_at. */
export const ledgerEntries = sqliteTable(
  'ledger_entries',
  {
    id: id(),
    type: text('type', { enum: LEDGER_TYPES }).notNull(),
    kind: text('kind', { enum: LEDGER_KINDS }).notNull(),
    amountCents: integer('amount_cents').notNull(),
    occurredOn: text('occurred_on').notNull(),
    category: text('category', { enum: LEDGER_CATEGORIES }).notNull(),
    description: text('description').notNull(),
    isPersonal: integer('is_personal', { mode: 'boolean' }).notNull().default(false),
    orderId: text('order_id').references(() => orders.id),
    /** Unique: an entry can be reversed only once. */
    reversesId: text('reverses_id')
      .unique()
      .references((): AnySQLiteColumn => ledgerEntries.id),
    source: text('source', { enum: LEDGER_SOURCES }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('ledger_entries_occurred_on_idx').on(t.occurredOn),
    index('ledger_entries_order_id_idx').on(t.orderId),
    check('ledger_entries_amount_cents_check', positiveCents(t.amountCents)),
    check('ledger_entries_occurred_on_check', calendarDate(t.occurredOn)),
    check('ledger_entries_kind_check', oneOf(t.kind, LEDGER_KINDS)),
    check('ledger_entries_source_check', oneOf(t.source, LEDGER_SOURCES)),
    check(
      'ledger_entries_category_check',
      sql`(${t.type} = 'income' AND ${oneOf(t.category, INCOME_CATEGORIES)}) OR (${t.type} = 'expense' AND ${oneOf(t.category, EXPENSE_CATEGORIES)})`,
    ),
    check(
      'ledger_entries_personal_check',
      sql`${t.isPersonal} IN (0, 1) AND ${t.isPersonal} = (${t.category} = 'personal')`,
    ),
    // Regular entries cannot pose as sales, and every sale (or its reversal) points to its order.
    check(
      'ledger_entries_sale_check',
      sql`(${t.kind} = 'reversal' OR (${t.kind} = 'sale') = (${t.category} = 'sale')) AND (${t.category} <> 'sale' OR ${t.orderId} IS NOT NULL)`,
    ),
    check(
      'ledger_entries_reversal_check',
      sql`(${t.kind} = 'reversal') = (${t.reversesId} IS NOT NULL)`,
    ),
  ],
)

export const pendingActions = sqliteTable(
  'pending_actions',
  {
    id: id(),
    /** The Telegram chat, which is one person: each one answers their own questions. */
    chatId: integer('chat_id').notNull(),
    intent: text('intent').notNull(),
    payload: text('payload', { mode: 'json' }).$type<unknown>().notNull(),
    /** The question waiting for an answer. Its buttons carry this id, and each new question gets another. */
    questionId: text('question_id').notNull(),
    /** When Telegram delivered that question. NULL until then: nothing can answer it yet. */
    askedAt: text('asked_at'),
    messageId: text('message_id').notNull().unique(),
    status: text('status', { enum: PENDING_ACTION_STATUSES }).notNull().default('pending'),
    expiresAt: text('expires_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('pending_actions_chat_id_idx').on(t.chatId),
    check('pending_actions_status_check', oneOf(t.status, PENDING_ACTION_STATUSES)),
  ],
)

/** Ids of the bot messages already handled, so one delivered twice counts once. */
export const processedMessages = sqliteTable('processed_messages', {
  id: text('id').primaryKey(),
  /** The answer still to be sent. Cleared once it goes out. */
  reply: text('reply', { mode: 'json' }).$type<Reply>(),
  createdAt: createdAt(),
})

/** Calls to the LLM on each São Paulo day: the daily limit, and how much they used. */
export const llmUsage = sqliteTable(
  'llm_usage',
  {
    day: text('day').primaryKey(),
    calls: integer('calls').notNull().default(0),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check('llm_usage_day_check', calendarDate(t.day))],
)
