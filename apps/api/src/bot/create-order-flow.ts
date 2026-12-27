import type { InterpretedMessage } from '@studio-am/shared'
import { listCustomers } from '../db/customers'
import { processed } from '../db/messages'
import { createOrder } from '../db/orders'
import { closeAction, type PendingAction } from '../db/pending-actions'
import { OrderError } from '../domain/orders'
import { askClaude } from '../lib/llm'
import type { Reply } from '../lib/telegram'
import {
  ask,
  type Context,
  finish,
  type Input,
  open,
  orUnavailable,
  repeat,
  sentOn,
} from './context'
import {
  type Answer,
  applyDueDate,
  applyMessage,
  type CreateOrderState,
  chooseOption,
  createOrderStateSchema,
  editQuestion,
  nextQuestion,
  type OrderDraft,
  readAnswer,
  toOrder,
} from './create-order'
import { botMessages } from './messages'
import { answerPrompt } from './prompt'
import { fold } from './question'

/** She sent a new order. */
export async function startCreateOrder(
  context: Context,
  interpreted: InterpretedMessage,
): Promise<Reply> {
  const day = sentOn(context)
  const rawMessage = context.message.text ?? ''
  const draft = applyMessage({ sentOn: day, rawMessage }, interpreted, day)
  return open(context, 'create_order', nextQuestion(draft, await listCustomers(context.db)))
}

export function answerCreateOrder(
  context: Context,
  pending: PendingAction,
  input: Input,
): Promise<Reply> {
  const state = createOrderStateSchema.parse(pending.payload)
  return act(context, pending, state, understand(state, input))
}

function understand(state: CreateOrderState, input: Input): Answer {
  if ('key' in input) return chooseOption(state, input.key)
  if (!('text' in input)) return { kind: 'invalid', problem: input.problem }
  // Always possible, even when it is not among the options.
  if (fold(input.text) === botMessages.cancel) return { kind: 'cancel' }
  return readAnswer(state, input.text)
}

async function act(
  context: Context,
  pending: PendingAction,
  state: CreateOrderState,
  answer: Answer,
): Promise<Reply> {
  const { db } = context
  const { draft } = state

  switch (answer.kind) {
    case 'draft':
      return ask(context, pending, nextQuestion(answer.draft, await listCustomers(db)))
    case 'edit':
      return ask(context, pending, editQuestion(draft))
    case 'cancel':
      return finish(context, { text: botMessages.cancelled }, [
        closeAction(db, pending.id, 'discarded'),
      ])
    case 'confirm':
      return save(context, pending, draft)
    case 'interpret':
      return interpret(context, pending, state)
    case 'invalid':
      return repeat(
        context,
        pending,
        state,
        answer.problem ?? botMessages.createOrder.finishFirst(draft.customerName),
      )
  }
}

async function interpret(
  context: Context,
  pending: PendingAction,
  state: CreateOrderState,
): Promise<Reply> {
  const { env, db, message } = context
  const { draft } = state
  const step = state.step === 'edit' ? 'edit' : 'dueDate'

  const interpreted = await orUnavailable(
    askClaude(env, db, answerPrompt(step, draft, message.text ?? '', message.sentAt)),
  )
  if (interpreted === 'unavailable') {
    return repeat(context, pending, state, botMessages.llmUnavailable)
  }
  const { invalidDate, invalidEdit, finishFirst } = botMessages.createOrder
  if (step === 'dueDate') {
    if (!interpreted) return repeat(context, pending, state, invalidDate)
    const dated = applyDueDate(draft, interpreted, sentOn(context))
    if (!dated) return repeat(context, pending, state, finishFirst(draft.customerName))
    if (!dated.dueDate) return repeat(context, pending, state, invalidDate)
    return ask(context, pending, nextQuestion(dated, await listCustomers(db)))
  }
  const changed = interpreted && applyMessage(draft, interpreted, sentOn(context))
  if (!changed || JSON.stringify(changed) === JSON.stringify(draft)) {
    return repeat(context, pending, state, invalidEdit)
  }
  return ask(context, pending, nextQuestion(changed, await listCustomers(db)))
}

async function save(context: Context, pending: PendingAction, draft: OrderDraft): Promise<Reply> {
  const { db, id } = context
  const reply: Reply = { text: botMessages.createOrder.saved }
  try {
    await createOrder(db, toOrder(draft), 'bot', {
      rawMessage: draft.rawMessage,
      alsoSave: [closeAction(db, pending.id, 'confirmed'), processed(db, id, reply)],
    })
    return reply
  } catch (error) {
    if (!(error instanceof OrderError)) throw error
    // A customer changed in the app since the summary, e.g. someone else got this name or phone.
    // Nothing was saved, and looking at the customers again tells what to ask.
    const state = nextQuestion(draft, await listCustomers(db))
    return ask(context, pending, state, botMessages.createOrder.changedMeanwhile)
  }
}
