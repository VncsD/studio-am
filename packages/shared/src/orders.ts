import { z } from 'zod'
import { ORDER_STATUSES, PERIODS } from './domain'
import {
  amountCentsSchema,
  calendarDateSchema,
  customerNameSchema,
  phoneSchema,
  requiredText,
} from './fields'

// What a client may send. Objects are strict, so trying to set `status`, `source` or a payment
// `kind` is an error: the server decides those.

const hasChange = (changes: object) => Object.values(changes).some((value) => value !== undefined)

export const newCustomerSchema = z.strictObject({
  name: customerNameSchema,
  phone: phoneSchema,
})

/** A phone can be fixed but not removed: she needs it to reach who owes her. */
export const updateCustomerSchema = newCustomerSchema.partial().refine(hasChange, {
  error: 'Expected at least one change',
})

/**
 * Either a customer that already exists or the data to create one with the order. With an existing
 * one, `phone` only fills in a missing number: it never replaces the one already saved.
 */
export const orderCustomerSchema = z.union([
  z.strictObject({ id: z.ulid(), phone: phoneSchema.optional() }),
  newCustomerSchema,
])

/**
 * The client may choose the id. Sending the same request again (she got no answer and tapped once
 * more) then carries the same id, and nothing is saved twice.
 */
const requestId = z.ulid().optional()

export const paymentSchema = z.strictObject({
  id: requestId,
  amountCents: amountCentsSchema,
  paidOn: calendarDateSchema,
})

const orderFields = {
  customer: orderCustomerSchema,
  description: requiredText(500),
  dueDate: calendarDateSchema,
  duePeriod: z.enum(PERIODS),
}

export const createOrderSchema = z.strictObject({
  id: requestId,
  ...orderFields,
  /** Left out when nothing was paid yet. */
  deposit: paymentSchema.optional(),
})

export const updateOrderSchema = z
  .strictObject(orderFields)
  .partial()
  .refine(hasChange, { error: 'Expected at least one change' })

/**
 * For both "deliver" and "complete": she may receive money at that moment, or not (`null`).
 * It must be said either way, so a request that lost its body cannot close an order without the money.
 */
export const closeOrderSchema = z.strictObject({
  payment: paymentSchema.nullable(),
})

/** A payment gets a new amount (and maybe a new date) or is removed, e.g. when registered twice. */
const paymentCorrectionSchema = z.union([
  z.strictObject({
    id: z.ulid(),
    amountCents: amountCentsSchema,
    paidOn: calendarDateSchema.optional(),
  }),
  z.strictObject({ id: z.ulid(), remove: z.literal(true) }),
])

/**
 * Payments left out stay as they are: removing one is always explicit, so an outdated screen cannot
 * erase a payment it never showed.
 */
export const correctPaymentsSchema = z.strictObject({
  payments: z
    .array(paymentCorrectionSchema)
    .min(1)
    .refine((payments) => new Set(payments.map(({ id }) => id)).size === payments.length, {
      error: 'Each payment can appear only once',
    }),
})

/** Query string of the order list. Both dates are inclusive and refer to the due date. */
export const listOrdersSchema = z
  .strictObject({
    from: calendarDateSchema.optional(),
    to: calendarDateSchema.optional(),
    status: z.enum(ORDER_STATUSES).optional(),
  })
  // YYYY-MM-DD sorts alphabetically in date order, so comparing strings is enough.
  .refine(({ from, to }) => !from || !to || from <= to, {
    error: '`from` must not be after `to`',
    path: ['to'],
  })

/**
 * Open orders, plus delivered ones with nothing paid: marked by mistake, or never going to be paid.
 * Shared so that the app only offers what the API accepts.
 */
export const canCancel = (order: {
  status: (typeof ORDER_STATUSES)[number]
  receivedCents: number
}): boolean =>
  order.status === 'open' || (order.status === 'delivered' && order.receivedCents === 0)

export type UpdateCustomer = z.infer<typeof updateCustomerSchema>
export type OrderCustomer = z.infer<typeof orderCustomerSchema>
export type Payment = z.infer<typeof paymentSchema>
export type CreateOrder = z.infer<typeof createOrderSchema>
export type UpdateOrder = z.infer<typeof updateOrderSchema>
export type CloseOrder = z.infer<typeof closeOrderSchema>
export type CorrectPayments = z.infer<typeof correctPaymentsSchema>
export type ListOrders = z.infer<typeof listOrdersSchema>
