// The order rules (docs/03-data-model.md, "Transition rules"), as pure functions: they receive the
// order as it is and return what must change. Reading and saving live in db/orders.ts.
import {
  type ORDER_STATUSES,
  type PAYMENT_KINDS,
  type Payment,
  saoPauloDate,
} from '@studio-am/shared'

export type OrderStatus = (typeof ORDER_STATUSES)[number]

export type OrderErrorCode =
  | 'order_not_found'
  | 'customer_not_found'
  | 'customer_name_taken'
  | 'customer_phone_taken'
  /** The order is not in a status that allows this action. */
  | 'invalid_status'
  /** Completing needs some money received. */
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
  payments: readonly { amountCents: number }[]
}

export interface OrderChange {
  status: OrderStatus
  deliveredAt?: string
  completedAt?: string
  cancelledAt?: string
  payment?: Payment & { kind: (typeof PAYMENT_KINDS)[number] }
  /** The sale to book in the cash book, in the same batch as the rest. */
  sale?: { amountCents: number; occurredOn: string; description: string }
}

function requireStatus(order: OrderState, ...allowed: OrderStatus[]) {
  if (!allowed.includes(order.status)) throw new OrderError('invalid_status')
}

export const receivedCents = (payments: OrderState['payments']): number =>
  payments.reduce((sum, { amountCents }) => sum + amountCents, 0)

/** Money received before the order is closed. It never changes the status. */
export function registerPayment(order: OrderState, payment: Payment): OrderChange {
  requireStatus(order, 'open', 'delivered')
  return { status: order.status, payment: { ...payment, kind: 'partial' } }
}

/** Delivered, but she says money is still owed. */
export function deliver(order: OrderState, now: Date, payment?: Payment): OrderChange {
  requireStatus(order, 'open')
  return {
    status: 'delivered',
    deliveredAt: now.toISOString(),
    payment: payment && { ...payment, kind: 'partial' },
  }
}

/** Delivered and, in her words, fully paid. The only way a sale enters the cash book. */
export function complete(order: OrderState, now: Date, payment?: Payment): OrderChange {
  requireStatus(order, 'open', 'delivered')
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
  requireStatus(order, 'open')
  return { status: 'cancelled', cancelledAt: now.toISOString() }
}
