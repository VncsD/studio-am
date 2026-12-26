// The order rules (docs/03-data-model.md, "Transition rules"), as pure functions: they receive the
// order as it is and return what must change. Reading and saving live in db/orders.ts.
import {
  type CorrectPayments,
  canCancel,
  type ORDER_STATUSES,
  type PAYMENT_KINDS,
  type Payment,
  saoPauloDate,
  type UpdateOrder,
} from '@studio-am/shared'

export type OrderStatus = (typeof ORDER_STATUSES)[number]

export type OrderErrorCode =
  | 'order_not_found'
  | 'customer_not_found'
  | 'customer_name_taken'
  | 'customer_phone_taken'
  /** The customer has no phone saved, and none came with the order. */
  | 'customer_phone_required'
  | 'payment_not_found'
  /** The order is not in a status that allows this action. */
  | 'invalid_status'
  /** A completed order needs some money received. */
  | 'nothing_received'
  /** The order changed between reading and saving it. */
  | 'conflict'

/** A refusal she can act on. The UI and the bot turn the code into a pt-BR message. */
export class OrderError extends Error {
  override name = 'OrderError'

  constructor(readonly code: OrderErrorCode) {
    super(code)
  }
}

/** The part of an order the rules need. */
export interface OrderState {
  status: OrderStatus
  description: string
  payments: readonly { id: string; amountCents: number }[]
  /** The sale that counts in the cash book now, if any: booked and not reversed. */
  sale?: SaleEntry
}

export interface SaleEntry {
  amountCents: number
  occurredOn: string
  description: string
}

export interface OrderChange {
  status: OrderStatus
  deliveredAt?: string
  /** `null` clears it, when the order is reopened. */
  completedAt?: string | null
  cancelledAt?: string
  payment?: Payment & { kind: (typeof PAYMENT_KINDS)[number] }
  details?: UpdateOrder
  corrections?: CorrectPayments['payments']
  /** Reverse the sale that counts now, before booking a new one (if any). */
  reverseSale?: true
  /** The sale to book in the cash book, in the same batch as the rest. */
  sale?: SaleEntry
}

function requireStatus(order: OrderState, ...allowed: OrderStatus[]) {
  if (!allowed.includes(order.status)) throw new OrderError('invalid_status')
}

export const receivedCents = (payments: readonly { amountCents: number }[]): number =>
  payments.reduce((sum, { amountCents }) => sum + amountCents, 0)

/** The payment, unless the order already has it: the same request sent again after a lost answer. */
const unlessRepeated = (order: OrderState, payment?: Payment): Payment | undefined =>
  order.payments.some(({ id }) => id === payment?.id) ? undefined : payment

/** Money received before the order is closed. It never changes the status. */
export function registerPayment(order: OrderState, payment: Payment): OrderChange {
  if (!unlessRepeated(order, payment)) return { status: order.status }
  requireStatus(order, 'open', 'delivered')
  return { status: order.status, payment: { ...payment, kind: 'partial' } }
}

/** Delivered, but she says money is still owed. */
export function deliver(order: OrderState, now: Date, received?: Payment): OrderChange {
  requireStatus(order, 'open')
  const payment = unlessRepeated(order, received)
  return {
    status: 'delivered',
    deliveredAt: now.toISOString(),
    payment: payment && { ...payment, kind: 'partial' },
  }
}

/** Delivered and, in her words, fully paid. The only way a sale enters the cash book. */
export function complete(order: OrderState, now: Date, received?: Payment): OrderChange {
  requireStatus(order, 'open', 'delivered')
  const payment = unlessRepeated(order, received)
  const amountCents = receivedCents(payment ? [...order.payments, payment] : order.payments)
  if (amountCents === 0) throw new OrderError('nothing_received')

  return {
    status: 'completed',
    // An order already delivered keeps its original delivery time.
    deliveredAt: order.status === 'open' ? now.toISOString() : undefined,
    completedAt: now.toISOString(),
    payment: payment && { ...payment, kind: 'final' },
    sale: { amountCents, occurredOn: saoPauloDate(now), description: order.description },
  }
}

/** Payments stay as history. They never reached the cash book, so it is not touched. */
export function cancel(order: OrderState, now: Date): OrderChange {
  if (!canCancel({ status: order.status, receivedCents: receivedCents(order.payments) })) {
    throw new OrderError('invalid_status')
  }
  return { status: 'cancelled', cancelledAt: now.toISOString() }
}

/**
 * Customer, description, date or period. The cash book is never touched: a sale already booked keeps
 * the description it had. Reopening just to fix a typo would move the sale to another month.
 */
export function edit(order: OrderState, details: UpdateOrder): OrderChange {
  requireStatus(order, 'open', 'delivered', 'completed')
  return { status: order.status, details }
}

/**
 * Fixes payments already registered. On a completed order whose total changes, the sale is reversed
 * and booked again on its original date, so the month it belongs to ends up right.
 */
export function correctPayments(
  order: OrderState,
  corrections: CorrectPayments['payments'],
): OrderChange {
  requireStatus(order, 'open', 'delivered', 'completed')
  const byId = new Map(corrections.map((correction) => [correction.id, correction]))
  const known = new Set(order.payments.map(({ id }) => id))
  if (corrections.some(({ id }) => !known.has(id))) throw new OrderError('payment_not_found')

  const change: OrderChange = { status: order.status, corrections }
  if (order.status !== 'completed') return change

  const corrected = order.payments
    .map((payment) => byId.get(payment.id) ?? payment)
    .filter((payment) => 'amountCents' in payment)
  const amountCents = receivedCents(corrected)
  if (amountCents === 0) throw new OrderError('nothing_received')

  const sale = bookedSale(order)
  if (amountCents === sale.amountCents) return change
  const { occurredOn, description } = sale
  return { ...change, reverseSale: true, sale: { amountCents, occurredOn, description } }
}

/** It was not actually paid: the sale leaves the cash book and the order goes back to "A cobrar". */
export function reopen(order: OrderState): OrderChange {
  requireStatus(order, 'completed')
  bookedSale(order)
  return { status: 'delivered', completedAt: null, reverseSale: true }
}

/** Every completed order has one, so a missing sale is a bug and not something she can act on. */
function bookedSale(order: OrderState): SaleEntry {
  if (!order.sale) throw new Error('Completed order without a sale in the cash book')
  return order.sale
}
