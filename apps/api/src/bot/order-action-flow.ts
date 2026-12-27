import type { InterpretedMessage } from '@studio-am/shared'
import { processed } from '../db/messages'
import { changeOrder, listActiveOrders, type OrderWithPayments } from '../db/orders'
import { closeAction, type PendingAction } from '../db/pending-actions'
import {
  cancel,
  complete,
  deliver,
  type OrderChange,
  OrderError,
  registerPayment,
} from '../domain/orders'
import type { Reply } from '../lib/telegram'
import { ask, type Context, finish, type Input, open, repeat, sentOn } from './context'
import { botMessages } from './messages'
import {
  chooseOrderOption,
  nextOrderQuestion,
  type OrderActionAnswer,
  type OrderActionDraft,
  orderActionStateSchema,
  readOrderAnswer,
  startDraft,
} from './order-action'

const texts = botMessages.orderAction

/** Read only, so there is nothing to confirm. */
export async function listReceivables(context: Context): Promise<Reply> {
  const orders = await listActiveOrders(context.db)
  const owed = orders.filter(({ status }) => status === 'delivered')
  return finish(context, { text: texts.receivables(owed) })
}

/** She wants to close, pay or cancel an order that already exists. */
export async function startOrderAction(
  context: Context,
  action: OrderActionDraft['action'],
  interpreted: InterpretedMessage,
): Promise<Reply> {
  const draft = startDraft(action, interpreted, sentOn(context))
  const next = nextOrderQuestion(draft, await listActiveOrders(context.db))
  if ('end' in next) return finish(context, { text: next.end })
  return open(context, action, next)
}

export async function answerOrderAction(
  context: Context,
  pending: PendingAction,
  input: Input,
): Promise<Reply> {
  const { db } = context
  const state = orderActionStateSchema.parse(pending.payload)

  let answer: OrderActionAnswer
  if ('key' in input) answer = chooseOrderOption(state, input.key, await listActiveOrders(db))
  else if ('text' in input) answer = readOrderAnswer(state, input.text)
  else answer = { kind: 'invalid', problem: input.problem }

  switch (answer.kind) {
    case 'draft':
      return askOrEnd(context, pending, answer.draft)
    case 'save':
      return save(context, pending, state.draft, answer.what)
    case 'stop':
      return finish(context, { text: answer.text }, [closeAction(db, pending.id, 'discarded')])
    case 'invalid': {
      const { finishFirst } = botMessages.createOrder
      return repeat(
        context,
        pending,
        state,
        answer.problem ?? finishFirst(state.draft.customerName),
      )
    }
  }
}

async function askOrEnd(
  context: Context,
  pending: PendingAction,
  draft: OrderActionDraft,
  before?: string,
): Promise<Reply> {
  const next = nextOrderQuestion(draft, await listActiveOrders(context.db))
  if (!('end' in next)) return ask(context, pending, next, before)
  return finish(context, { text: next.end }, [closeAction(context.db, pending.id, 'discarded')])
}

type SaveKind = Extract<OrderActionAnswer, { kind: 'save' }>['what']

async function save(
  context: Context,
  pending: PendingAction,
  draft: OrderActionDraft,
  what: SaveKind,
): Promise<Reply> {
  const { db, id } = context
  const reply: Reply = { text: texts.saved[what] }
  try {
    await changeOrder(
      db,
      draft.orderId ?? '',
      'bot',
      (order) => decide(order, draft, what, new Date(context.message.sentAt)),
      [closeAction(db, pending.id, 'confirmed'), processed(db, id, reply)],
    )
    return reply
  } catch (error) {
    if (!(error instanceof OrderError)) throw error
    // The order changed in the app since the question. Nothing was saved: show it as it is now.
    return askOrEnd(context, pending, draft, texts.changedMeanwhile)
  }
}

function decide(
  order: OrderWithPayments,
  draft: OrderActionDraft,
  what: SaveKind,
  now: Date,
): OrderChange {
  // She confirmed the amounts of the summary, not the ones the order has now.
  if (order.updatedAt !== draft.seenAt) throw new OrderError('conflict')
  const payment = draft.amountCents
    ? { amountCents: draft.amountCents, paidOn: draft.sentOn }
    : undefined

  if (what === 'cancel') return cancel(order, now)
  if (what === 'complete') return complete(order, now, payment)
  if (what === 'owe' && order.status === 'open') return deliver(order, now, payment)
  // Already delivered, and still owed: only the payment is new, if there is one.
  return payment ? registerPayment(order, payment) : { status: order.status }
}
