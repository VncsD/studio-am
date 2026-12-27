// The conversations about an order that already exists (docs/04-bot.md): closing it, registering a
// payment and cancelling it. Pure functions: from what is known, which question comes next; and what
// an answer changes. The domain rules still decide what each action is allowed to do.
import {
  amountCentsSchema,
  canCancel,
  customerNameSchema,
  type InterpretedMessage,
  parseCents,
  spokenDateSchema,
} from '@studio-am/shared'
import { z } from 'zod'
import type { ActiveOrder } from '../db/orders'
import { matchesDate } from '../domain/due-date'
import { botMessages } from './messages'
import { fold, matchesName, type Option, questionSchema } from './question'

export const ORDER_ACTIONS = ['complete_order', 'register_payment', 'cancel_order'] as const

const draftSchema = z.object({
  action: z.enum(ORDER_ACTIONS),
  /** The day she sent the message, in São Paulo: when the money was received. */
  sentOn: z.iso.date(),
  // What she said to identify the order.
  customerName: z.string().optional(),
  description: z.string().optional(),
  dueDate: spokenDateSchema.optional(),
  orderId: z.string().optional(),
  /** `updated_at` of the order in the question. If it changed since, she confirmed something else. */
  seenAt: z.string().optional(),
  /** Received now. Missing until she says how much: the bot never assumes. */
  amountCents: z.int().optional(),
  /** She received something, and has to say how much. */
  needsAmount: z.boolean().optional(),
})

export const orderActionStateSchema = z.object({
  draft: draftSchema,
  step: z.enum([
    'customerName',
    'order',
    'received',
    'amount',
    'settled',
    'confirmPayment',
    'confirmCancel',
  ]),
  question: questionSchema,
})

export type OrderActionDraft = z.infer<typeof draftSchema>
export type OrderActionState = z.infer<typeof orderActionStateSchema>

const texts = botMessages.orderAction
const cancelOption: Option = { key: 'cancel', mark: '❌', text: botMessages.cancel }
const giveUpOption: Option = { key: 'keep', mark: '❌', text: texts.giveUp }
const editOption: Option = { key: 'edit', mark: '✏️', text: texts.edit }

/** More than this is a long list of buttons: better to ask whose order it is. */
const MAX_CHOICES = 8

/** The start of a conversation, from what the LLM understood. */
export function startDraft(
  action: OrderActionDraft['action'],
  message: InterpretedMessage,
  sentOn: string,
): OrderActionDraft {
  const { customerName, description, dueDate, payment } = message
  return {
    action,
    sentOn,
    customerName: customerNameSchema.safeParse(customerName).data,
    description: description ?? undefined,
    dueDate: dueDate ?? undefined,
    amountCents: payment.kind === 'paid' ? readAmount(payment.amount ?? '') : undefined,
    needsAmount: payment.kind === 'paid',
  }
}

const readAmount = (text: string): number | undefined =>
  amountCentsSchema.safeParse(parseCents(text)).data

/** Every word she said is in the description: "bolo" finds "Bolo + 100 docinhos". */
const matchesDescription = (description: string, said: string) => {
  const words = new Set(fold(description).split(/[^\p{L}\p{N}]+/u))
  return fold(said)
    .split(/[^\p{L}\p{N}]+/u)
    .every((word) => words.has(word) || word === '')
}

/**
 * The orders she may mean. The name has to match. The day and the description only narrow the list
 * down: if they match nothing, she may have misremembered, and the question shows what there is.
 */
function findOrders(draft: OrderActionDraft, orders: ActiveOrder[]): ActiveOrder[] {
  const { customerName, dueDate, description, sentOn } = draft
  const named = customerName
    ? orders.filter((order) => matchesName(order.customerName, customerName))
    : orders
  const onDay = (order: ActiveOrder) => !!dueDate && matchesDate(order.dueDate, dueDate, sentOn)
  const described = (order: ActiveOrder) =>
    !!description && matchesDescription(order.description, description)

  const both = named.filter((order) => onDay(order) && described(order))
  if (both.length > 0) return both
  // The day may point to one order and the description to another: she chooses.
  const either = named.filter((order) => onDay(order) || described(order))
  return either.length > 0 ? either : named
}

/** The next question, or a text that ends the conversation because there is nothing to do. */
export function nextOrderQuestion(
  known: OrderActionDraft,
  orders: ActiveOrder[],
): OrderActionState | { end: string } {
  const draft = { ...known }
  // "Cancelar" would be ambiguous while cancelling an order.
  const leaveOption = draft.action === 'cancel_order' ? giveUpOption : cancelOption
  const ask = (
    step: OrderActionState['step'],
    text: string,
    options: Option[] = [leaveOption],
  ): OrderActionState => ({ draft, step, question: { text, options } })

  let order = orders.find(({ id }) => id === draft.orderId)
  if (draft.orderId && !order) return { end: texts.notActive }
  if (!order) {
    const found = findOrders(draft, orders)
    if (found.length === 0) return { end: texts.notFound(draft.customerName) }
    if (found.length > MAX_CHOICES && !draft.customerName) {
      return ask('customerName', texts.askCustomerName)
    }
    if (found.length > 1) {
      return ask('order', texts.whichOrder, [
        ...found.map((option, index) => ({
          key: option.id,
          mark: `${index + 1}.`,
          text: texts.orderChoice(option, draft.sentOn),
        })),
        leaveOption,
      ])
    }
    order = found[0] as ActiveOrder
    draft.orderId = order.id
  }
  draft.customerName = order.customerName
  draft.seenAt = order.updatedAt

  if (draft.action === 'cancel_order') {
    if (!canCancel(order)) return { end: texts.cannotCancel(order.customerName) }
    return ask('confirmCancel', texts.cancelSummary(order, draft.sentOn), [
      { key: 'confirm', mark: '✅', text: texts.confirmCancel },
      { key: 'keep', mark: '❌', text: texts.keep },
    ])
  }

  if (draft.amountCents) {
    const summary = { order, today: draft.sentOn, amountCents: draft.amountCents }
    if (draft.action === 'register_payment' && order.status === 'open') {
      return ask('confirmPayment', texts.paymentSummary(summary), [
        { key: 'confirm', mark: '✅', text: texts.confirm },
        editOption,
        cancelOption,
      ])
    }
    const text =
      draft.action === 'complete_order'
        ? texts.deliverySummary(summary)
        : texts.paymentSummary(summary)
    return ask('settled', `${text}\n${texts.isSettled}`, [
      { key: 'settled', mark: '✅', text: texts.settled },
      { key: 'owes', mark: '⏳', text: texts.owes },
      editOption,
      cancelOption,
    ])
  }
  if (draft.action === 'register_payment' || draft.needsAmount) {
    return ask('amount', texts.askAmount(order, draft.sentOn))
  }
  return ask('received', texts.askReceived(order, draft.sentOn), [
    { key: 'yes', mark: '💰', text: texts.receivedMore },
    { key: 'settled', mark: '✅', text: texts.alreadyPaid },
    { key: 'owes', mark: '⏳', text: texts.paysLater },
    cancelOption,
  ])
}

export type OrderActionAnswer =
  | { kind: 'draft'; draft: OrderActionDraft }
  /** What to do with the order. `owe` is a delivery, or a payment, that leaves money to collect. */
  | { kind: 'save'; what: 'complete' | 'owe' | 'pay' | 'cancel' }
  | { kind: 'stop'; text: string }
  | { kind: 'invalid'; problem?: string }

/** She chose one of the options, by button or by typing it. */
export function chooseOrderOption(
  { step, draft, question }: OrderActionState,
  key: string,
  orders: ActiveOrder[],
): OrderActionAnswer {
  if (!question.options.some((option) => option.key === key)) return { kind: 'invalid' }
  if (step === 'order' && key !== 'cancel' && key !== 'keep') {
    return { kind: 'draft', draft: { ...draft, orderId: key } }
  }
  switch (key) {
    case 'cancel':
      return { kind: 'stop', text: botMessages.cancelled }
    case 'keep':
      return { kind: 'stop', text: texts.kept }
    case 'confirm':
      return { kind: 'save', what: step === 'confirmCancel' ? 'cancel' : 'pay' }
    case 'owes':
      return { kind: 'save', what: 'owe' }
    case 'edit':
    case 'yes':
      return {
        kind: 'draft',
        draft: { ...draft, amountCents: undefined, needsAmount: true },
      }
    case 'settled': {
      // "Já estava pago", with nothing registered: the sale needs an amount, so ask for it.
      const order = orders.find(({ id }) => id === draft.orderId)
      if (!draft.amountCents && order?.receivedCents === 0) {
        return { kind: 'draft', draft: { ...draft, needsAmount: true } }
      }
      return { kind: 'save', what: 'complete' }
    }
    default:
      return { kind: 'invalid' }
  }
}

/** She typed something that is not one of the options. */
export function readOrderAnswer(
  { step, draft }: OrderActionState,
  text: string,
): OrderActionAnswer {
  if (fold(text) === botMessages.cancel) {
    // Here "cancelar" could mean cancelling the order or giving up on it, so it counts as neither.
    if (draft.action === 'cancel_order') return { kind: 'invalid', problem: texts.cancelWhat }
    return { kind: 'stop', text: botMessages.cancelled }
  }
  if (step === 'customerName') {
    const customerName = customerNameSchema.safeParse(text).data
    if (!customerName) return { kind: 'invalid', problem: botMessages.createOrder.invalidName }
    return { kind: 'draft', draft: { ...draft, customerName } }
  }
  if (step === 'amount') {
    const amountCents = readAmount(text)
    if (!amountCents) return { kind: 'invalid', problem: botMessages.createOrder.invalidAmount }
    return { kind: 'draft', draft: { ...draft, amountCents } }
  }
  return { kind: 'invalid' }
}
