import { type InterpretedMessage, saoPauloDate } from '@studio-am/shared'
import { ulid } from 'ulid'
import type { Db } from '../db/client'
import { listCustomers } from '../db/customers'
import { processed } from '../db/messages'
import { createOrder } from '../db/orders'
import {
  askNext,
  closeAction,
  findPending,
  openAction,
  type PendingAction,
} from '../db/pending-actions'
import { saveAll, type Write } from '../db/save'
import { OrderError } from '../domain/orders'
import { LlmUnavailable } from '../lib/llm'
import type { BotMessage, Reply } from '../lib/telegram'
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
import { interpretAnswer, interpretMessage } from './prompt'
import { fold, matchOption, readButton, toReply } from './question'

interface Context {
  env: Env
  db: Db
  message: BotMessage
  /** The id of the message in `processed_messages`. */
  id: string
}

/**
 * Decides what a message means, and saves what it changes together with the answer, in one batch.
 * The caller sends the answer.
 */
export async function respond(context: Context): Promise<Reply> {
  const { db, message } = context
  const pending = await findPending(db, message.chatId)

  if (message.tap) {
    const { questionId, key } = readButton(message.tap.data)
    // A button only answers its own question, even if a newer one has the same options.
    if (pending?.questionId !== questionId)
      return finish(context, { text: botMessages.oldQuestion })
    const state = readState(pending)
    return handleAnswer(context, pending, state, chooseOption(state, key))
  }

  if (pending) {
    const state = readState(pending)
    return handleAnswer(context, pending, state, readTyped(pending, state, message))
  }
  if (!message.text) return finish(context, { text: botMessages.textOnly })
  return startRequest(context, message.text)
}

const readState = (pending: PendingAction): CreateOrderState =>
  createOrderStateSchema.parse(pending.payload)

/** Saves that the message was handled, with everything it changes. */
async function finish({ db, id }: Context, reply: Reply, writes: Write[] = []): Promise<Reply> {
  await saveAll(db, [...writes, processed(db, id, reply)], {})
  return reply
}

function readTyped(pending: PendingAction, state: CreateOrderState, message: BotMessage): Answer {
  if (!message.text) return { kind: 'invalid', problem: botMessages.textOnly }
  // Sent before the question reached her (messages can be handled out of order), so it answers
  // something else. Telegram counts in seconds, and nobody reads and answers within the same one.
  if (!pending.askedAt || message.sentAt <= pending.askedAt) return { kind: 'invalid' }

  const key = matchOption(state.question.options, message.text)
  if (key) return chooseOption(state, key)
  // Always possible, even when it is not among the options.
  if (fold(message.text) === botMessages.cancel) return { kind: 'cancel' }
  return readAnswer(state, message.text)
}

/** Answers that only make sense for a question. With none waiting, they are not worth an LLM call. */
const BARE_ANSWERS = ['confirmar', 'editar', 'cancelar', 'sim', 'nao', 'ainda nao', '✅', '✏', '❌']

async function startRequest(context: Context, text: string): Promise<Reply> {
  const { env, db, message } = context
  if (BARE_ANSWERS.includes(fold(text))) {
    return finish(context, { text: botMessages.nothingPending })
  }

  const interpreted = await orUnavailable(interpretMessage(env, db, text, message.sentAt))
  if (interpreted === 'unavailable') return finish(context, { text: botMessages.llmUnavailable })
  if (interpreted?.intent === 'several_orders') {
    return finish(context, { text: botMessages.oneOrderAtATime })
  }
  if (interpreted?.intent !== 'create_order') return finish(context, { text: botMessages.help })

  const sentOn = saoPauloDate(new Date(message.sentAt))
  const draft = applyMessage({ sentOn, rawMessage: text }, interpreted, sentOn)
  const state = nextQuestion(draft, await listCustomers(db))
  const questionId = ulid()
  return finish(
    context,
    toReply(state.question, questionId),
    openAction(db, {
      chatId: message.chatId,
      messageId: context.id,
      intent: 'create_order',
      questionId,
      payload: state,
    }),
  )
}

async function handleAnswer(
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

/** Moves on to another question. */
function ask(
  context: Context,
  pending: PendingAction,
  state: CreateOrderState,
  before?: string,
): Promise<Reply> {
  const questionId = ulid()
  return finish(context, toReply(state.question, questionId, before), [
    askNext(context.db, pending.id, questionId, state),
  ])
}

/** Asks the same thing again. Nothing changes, so the buttons she already has still work. */
const repeat = (
  context: Context,
  pending: PendingAction,
  state: CreateOrderState,
  before: string,
): Promise<Reply> => finish(context, toReply(state.question, pending.questionId, before))

async function interpret(
  context: Context,
  pending: PendingAction,
  state: CreateOrderState,
): Promise<Reply> {
  const { env, db, message } = context
  const { draft } = state
  const step = state.step === 'edit' ? 'edit' : 'dueDate'

  const interpreted = await orUnavailable(
    interpretAnswer(env, db, step, draft, message.text ?? '', message.sentAt),
  )
  if (interpreted === 'unavailable') {
    return repeat(context, pending, state, botMessages.llmUnavailable)
  }
  const sentOn = saoPauloDate(new Date(message.sentAt))
  const { invalidDate, invalidEdit, finishFirst } = botMessages.createOrder
  if (step === 'dueDate') {
    if (!interpreted) return repeat(context, pending, state, invalidDate)
    const dated = applyDueDate(draft, interpreted, sentOn)
    if (!dated) return repeat(context, pending, state, finishFirst(draft.customerName))
    if (!dated.dueDate) return repeat(context, pending, state, invalidDate)
    return ask(context, pending, nextQuestion(dated, await listCustomers(db)))
  }
  const changed = interpreted && applyMessage(draft, interpreted, sentOn)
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

/** A failure that passes goes on, so that the queue tries again. */
async function orUnavailable(
  answer: Promise<InterpretedMessage | undefined>,
): Promise<InterpretedMessage | undefined | 'unavailable'> {
  try {
    return await answer
  } catch (error) {
    if (!(error instanceof LlmUnavailable)) throw error
    console.error('LLM unavailable:', error.message)
    return 'unavailable'
  }
}
