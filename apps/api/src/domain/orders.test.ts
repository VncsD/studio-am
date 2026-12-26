// Transition rules of docs/03-data-model.md, without the database.
import { describe, expect, it } from 'vitest'
import {
  cancel,
  complete,
  correctPayments,
  deliver,
  edit,
  OrderError,
  type OrderState,
  type OrderStatus,
  registerPayment,
  reopen,
} from './orders'

const NOW = new Date('2026-12-15T15:00:00.000Z')
const PAYMENT = { amountCents: 13000, paidOn: '2026-12-15' }

const order = (status: OrderStatus, ...amounts: number[]): OrderState => ({
  status,
  description: 'Bolo fictício',
  payments: amounts.map((amountCents, index) => ({ id: `payment-${index}`, amountCents })),
})

describe('order transitions', () => {
  it('registers a payment without changing the status or booking a sale', () => {
    for (const status of ['open', 'delivered'] as const) {
      expect(registerPayment(order(status, 5000), PAYMENT)).toEqual({
        status,
        payment: { ...PAYMENT, kind: 'partial' },
      })
    }
  })

  it('ignores a payment the order already has, so a repeated request never counts twice', () => {
    const repeated = { ...PAYMENT, id: 'payment-0' }
    const paid = order('delivered', PAYMENT.amountCents)

    expect(registerPayment(paid, repeated)).toEqual({ status: 'delivered' })
    expect(deliver(order('open', PAYMENT.amountCents), NOW, repeated).payment).toBeUndefined()
    const completed = complete(paid, NOW, repeated)
    expect(completed.payment).toBeUndefined()
    expect(completed.sale?.amountCents).toBe(PAYMENT.amountCents)
  })

  it('delivers with money still owed, without booking a sale', () => {
    const change = deliver(order('open', 5000), NOW, PAYMENT)
    expect(change).toEqual({
      status: 'delivered',
      deliveredAt: NOW.toISOString(),
      payment: { ...PAYMENT, kind: 'partial' },
    })
  })

  it('completes a delivered order, selling everything received and keeping delivered_at', () => {
    const change = complete(order('delivered', 5000, 2000), NOW, PAYMENT)
    expect(change).toMatchObject({
      status: 'completed',
      completedAt: NOW.toISOString(),
      payment: { ...PAYMENT, kind: 'final' },
      sale: { amountCents: 20000, occurredOn: '2026-12-15' },
    })
    expect(change.deliveredAt).toBeUndefined()
  })

  it('completes an open order with no new payment, delivering it at the same time', () => {
    const change = complete(order('open', 5000), NOW)
    expect(change).toMatchObject({
      status: 'completed',
      deliveredAt: NOW.toISOString(),
      sale: { amountCents: 5000 },
    })
    expect(change.payment).toBeUndefined()
  })

  it('refuses completing with nothing received', () => {
    expect(() => complete(order('delivered'), NOW)).toThrow(new OrderError('nothing_received'))
  })

  it('dates the sale by the São Paulo day, late on the last evening of the month', () => {
    // 22:30 on 31 December in São Paulo, already January in UTC.
    const change = complete(order('delivered', 5000), new Date('2027-01-01T01:30:00.000Z'))
    expect(change.sale?.occurredOn).toBe('2026-12-31')
    expect(change.completedAt).toBe('2027-01-01T01:30:00.000Z')
  })

  it('cancels an open order, with no payment or sale', () => {
    expect(cancel(order('open', 5000), NOW)).toEqual({
      status: 'cancelled',
      cancelledAt: NOW.toISOString(),
    })
  })

  it('cancels a delivered order only when nothing was paid', () => {
    expect(cancel(order('delivered'), NOW).status).toBe('cancelled')
    expect(() => cancel(order('delivered', 5000), NOW)).toThrow(new OrderError('invalid_status'))
  })

  it('edits a completed order without touching the cash book', () => {
    const details = { description: 'Torta fictícia' }
    expect(edit(order('completed', 5000), details)).toEqual({ status: 'completed', details })
  })

  const actions = {
    registerPayment: (o: OrderState) => registerPayment(o, PAYMENT),
    deliver: (o: OrderState) => deliver(o, NOW),
    complete: (o: OrderState) => complete(o, NOW),
    cancel: (o: OrderState) => cancel(o, NOW),
    edit: (o: OrderState) => edit(o, { description: 'Torta fictícia' }),
    correctPayments: (o: OrderState) => correctPayments(o, [{ id: 'payment-0', ...PAYMENT }]),
    reopen: (o: OrderState) => reopen(o),
  }

  it.each<[keyof typeof actions, OrderStatus[]]>([
    ['registerPayment', ['completed', 'cancelled']],
    ['deliver', ['delivered', 'completed', 'cancelled']],
    ['complete', ['completed', 'cancelled']],
    ['cancel', ['delivered', 'completed', 'cancelled']],
    ['edit', ['cancelled']],
    ['correctPayments', ['cancelled']],
    ['reopen', ['open', 'delivered', 'cancelled']],
  ])('%s refuses the statuses %j', (action, refused) => {
    for (const status of refused) {
      expect(() => actions[action](order(status, 5000)), status).toThrow(
        new OrderError('invalid_status'),
      )
    }
  })
})

describe('payment corrections', () => {
  const removeAll = [{ id: 'payment-0', remove: true as const }]

  it('lets an open order end with nothing received, but not a completed one', () => {
    expect(correctPayments(order('open', 5000), removeAll)).toEqual({
      status: 'open',
      corrections: removeAll,
    })
    expect(() => correctPayments(order('completed', 5000), removeAll)).toThrow(
      new OrderError('nothing_received'),
    )
  })

  it('refuses a payment that is not from this order', () => {
    expect(() => correctPayments(order('open', 5000), [{ id: 'payment-9', ...PAYMENT }])).toThrow(
      new OrderError('payment_not_found'),
    )
  })
})
