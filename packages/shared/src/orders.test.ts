import { describe, expect, it } from 'vitest'
import {
  closeOrderSchema,
  correctPaymentsSchema,
  createOrderSchema,
  listOrdersSchema,
  updateOrderSchema,
} from './orders'

const CUSTOMER_ID = '01JG0000000000000000000001'
const PAYMENT_A = '01JG0000000000000000000002'
const PAYMENT_B = '01JG0000000000000000000003'

const payment = { amountCents: 9000, paidOn: '2026-12-26' }
const order = {
  customer: { id: CUSTOMER_ID },
  description: 'Bolo + 100 docinhos',
  dueDate: '2026-12-27',
  duePeriod: 'afternoon',
}

describe('createOrderSchema', () => {
  it('accepts an order with nothing paid', () => {
    expect(createOrderSchema.parse(order)).toEqual(order)
  })

  it('accepts an order with a deposit', () => {
    const input = { ...order, deposit: payment }
    expect(createOrderSchema.parse(input)).toEqual(input)
  })

  it.each([{ name: 'Carla' }, { name: 'Carla', phone: '+5548999998888' }])(
    'accepts the new customer %j',
    (customer) => {
      expect(createOrderSchema.parse({ ...order, customer }).customer).toEqual(customer)
    },
  )

  it.each(['morning', 'afternoon', 'evening'])('accepts the period %s', (duePeriod) => {
    expect(createOrderSchema.safeParse({ ...order, duePeriod }).success).toBe(true)
  })

  it.each(['customer', 'description', 'dueDate', 'duePeriod'])('requires %s', (field) => {
    expect(createOrderSchema.safeParse({ ...order, [field]: undefined }).success).toBe(false)
  })

  it.each([
    { customer: {} },
    { customer: { id: 'carla' } },
    { customer: { name: '   ' } },
    { customer: { phone: '+5548999998888' } },
    { customer: { name: 'Carla', phone: '48 99999-8888' } },
    // An existing customer or a new one, never a mix of the two.
    { customer: { id: CUSTOMER_ID, name: 'Carla' } },
    { description: '   ' },
    { dueDate: '2027-02-29' },
    { duePeriod: 'tarde' },
    { duePeriod: '15:00' },
    { deposit: { ...payment, amountCents: 0 } },
    { deposit: { ...payment, amountCents: 90.5 } },
    { deposit: { amountCents: 9000 } },
    { deposit: { paidOn: '2026-12-26' } },
  ])('rejects %j', (change) => {
    expect(createOrderSchema.safeParse({ ...order, ...change }).success).toBe(false)
  })

  // The server decides these, and there is no order total (docs/03, "Derived values").
  it.each([
    { status: 'completed' },
    { source: 'app' },
    { completedAt: '2026-12-26T12:00:00Z' },
    { totalCents: 18000 },
    { deposit: { ...payment, kind: 'final' } },
    { deposit: { ...payment, source: 'whatsapp' } },
  ])('refuses %j', (change) => {
    expect(createOrderSchema.safeParse({ ...order, ...change }).success).toBe(false)
  })
})

describe('updateOrderSchema', () => {
  it.each([
    { customer: { id: CUSTOMER_ID } },
    { description: 'Bolo de cenoura' },
    { dueDate: '2027-01-01' },
    { duePeriod: 'evening' },
  ])('accepts the single change %j', (change) => {
    expect(updateOrderSchema.parse(change)).toEqual(change)
  })

  it.each([
    {},
    { description: undefined },
    { description: '  ' },
    { dueDate: '2026-11-31' },
    { status: 'completed' },
    { description: 'Bolo', status: 'open' },
    { description: 'Bolo', source: 'app' },
    // Payments have their own rules; an edit must not slip one in.
    { description: 'Bolo', deposit: payment },
  ])('rejects %j', (change) => {
    expect(updateOrderSchema.safeParse(change).success).toBe(false)
  })
})

describe('closeOrderSchema', () => {
  it.each([{}, { payment }])('accepts %j', (input) => {
    expect(closeOrderSchema.parse(input)).toEqual(input)
  })

  it.each([
    { payment: { ...payment, amountCents: 0 } },
    { payment: { ...payment, amountCents: -9000 } },
    { payment: { ...payment, paidOn: '2026-12-32' } },
    { payment: { ...payment, kind: 'final' } },
    { status: 'completed' },
  ])('rejects %j', (input) => {
    expect(closeOrderSchema.safeParse(input).success).toBe(false)
  })
})

describe('correctPaymentsSchema', () => {
  const a = { id: PAYMENT_A, amountCents: 8000 }
  const b = { id: PAYMENT_B, amountCents: 9000 }

  const removeB = { id: PAYMENT_B, remove: true }

  it.each([[[a]], [[a, b]], [[{ ...a, paidOn: '2026-12-20' }]], [[removeB]], [[a, removeB]]])(
    'accepts %j',
    (payments) => {
      expect(correctPaymentsSchema.parse({ payments })).toEqual({ payments })
    },
  )

  it.each([
    {},
    { payments: [] },
    { payments: [a, a] },
    { payments: [a, { ...a, amountCents: 7000 }] },
    { payments: [b, removeB] },
    { payments: [{ ...b, remove: true }] },
    { payments: [{ id: PAYMENT_B, remove: false }] },
    { payments: [{ id: PAYMENT_B }] },
    { payments: [{ ...a, paidOn: '2026-02-30' }] },
    { payments: [{ ...a, amountCents: 0 }] },
    { payments: [{ ...a, amountCents: -8000 }] },
    { payments: [{ amountCents: 8000 }] },
    { payments: [{ ...a, kind: 'final' }] },
    // The new sale keeps the original date and the order stays completed (docs/03).
    { payments: [a], occurredOn: '2026-12-26' },
    { payments: [a], status: 'delivered' },
  ])('rejects %j', (input) => {
    expect(correctPaymentsSchema.safeParse(input).success).toBe(false)
  })
})

describe('listOrdersSchema', () => {
  it.each([
    {},
    { from: '2026-12-26' },
    { to: '2026-12-26' },
    { from: '2026-12-26', to: '2026-12-26' },
    { from: '2026-12-31', to: '2027-01-01' },
    { status: 'open' },
    { status: 'delivered' },
    { status: 'completed' },
    { status: 'cancelled' },
  ])('accepts %j', (query) => {
    expect(listOrdersSchema.parse(query)).toEqual(query)
  })

  it.each([
    { from: '2026-12-27', to: '2026-12-26' },
    { from: '2027-01-01', to: '2026-12-31' },
    { from: '2026-02-30' },
    { to: '2026-12' },
    { status: 'a_cobrar' },
    { status: 'pending' },
    { source: 'app' },
  ])('rejects %j', (query) => {
    expect(listOrdersSchema.safeParse(query).success).toBe(false)
  })
})
