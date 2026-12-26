// Only what the order schemas add. The rules of each field are tested in fields.test.ts.
import { describe, expect, it } from 'vitest'
import {
  closeOrderSchema,
  correctPaymentsSchema,
  createOrderSchema,
  listOrdersSchema,
  updateOrderSchema,
} from './orders'

const CUSTOMER_ID = '01JG0000000000000000000001'
const PHONE = '+5500900000001'
const newCustomer = { name: 'Carla', phone: PHONE }
const payment = { amountCents: 9000, paidOn: '2026-12-26' }
const order = {
  customer: { id: CUSTOMER_ID },
  description: 'Bolo + 100 docinhos',
  dueDate: '2026-12-27',
  duePeriod: 'afternoon',
}

describe('createOrderSchema', () => {
  it.each([
    ['an existing customer and nothing paid', order],
    ['a new customer and a deposit', { ...order, customer: newCustomer, deposit: payment }],
    ['a phone for an existing customer', { ...order, customer: { id: CUSTOMER_ID, phone: PHONE } }],
  ])('accepts %s', (_, input) => {
    expect(createOrderSchema.parse(input)).toEqual(input)
  })

  it.each([
    // The server decides these.
    { status: 'completed' },
    { source: 'app' },
    { deposit: { ...payment, kind: 'final' } },
    // An existing customer or a new one, never a mix of the two.
    { customer: { id: CUSTOMER_ID, ...newCustomer } },
    // A new customer needs a phone.
    { customer: { name: 'Carla' } },
  ])('refuses %j', (change) => {
    expect(createOrderSchema.safeParse({ ...order, ...change }).success).toBe(false)
  })
})

describe('updateOrderSchema', () => {
  it('accepts a single change', () => {
    expect(updateOrderSchema.safeParse({ duePeriod: 'evening' }).success).toBe(true)
  })

  it.each([{}, { description: undefined }, { description: 'Bolo', status: 'completed' }])(
    'refuses %j',
    (change) => {
      expect(updateOrderSchema.safeParse(change).success).toBe(false)
    },
  )
})

it('closes an order only when told whether there was a payment', () => {
  expect(closeOrderSchema.safeParse({ payment }).success).toBe(true)
  expect(closeOrderSchema.safeParse({ payment: null }).success).toBe(true)
  expect(closeOrderSchema.safeParse({}).success).toBe(false)
})

describe('correctPaymentsSchema', () => {
  const a = { id: '01JG0000000000000000000002', amountCents: 8000 }
  const b = { id: '01JG0000000000000000000003', amountCents: 9000 }
  const removeB = { id: b.id, remove: true }

  it('accepts a new amount and a removal', () => {
    expect(correctPaymentsSchema.safeParse({ payments: [a, removeB] }).success).toBe(true)
  })

  it.each([
    ['no payments', []],
    ['the same payment twice', [b, removeB]],
    ['an amount on a removed payment', [{ ...b, remove: true }]],
  ])('refuses %s', (_, payments) => {
    expect(correctPaymentsSchema.safeParse({ payments }).success).toBe(false)
  })
})

describe('listOrdersSchema', () => {
  it('accepts a single day', () => {
    const day = { from: '2026-12-26', to: '2026-12-26' }
    expect(listOrdersSchema.safeParse(day).success).toBe(true)
  })

  it('refuses an inverted range', () => {
    const range = { from: '2027-01-01', to: '2026-12-31' }
    expect(listOrdersSchema.safeParse(range).success).toBe(false)
  })
})
