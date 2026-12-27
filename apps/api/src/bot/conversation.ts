import { findPending, type PendingAction } from '../db/pending-actions'
import { askClaude } from '../lib/llm'
import type { BotMessage, Reply } from '../lib/telegram'
import { listAgenda } from './agenda'
import { type Context, finish, type Input, orUnavailable } from './context'
import { answerCreateOrder, startCreateOrder } from './create-order-flow'
import { botMessages } from './messages'
import { answerOrderAction, listReceivables, startOrderAction } from './order-action-flow'
import { messagePrompt } from './prompt'
import { fold, matchOption, questionSchema, readButton } from './question'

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
    if (pending?.questionId !== questionId) {
      return finish(context, { text: botMessages.oldQuestion })
    }
    return answer(context, pending, { key })
  }
  if (pending) return answer(context, pending, readTyped(pending, message))
  if (!message.text) return finish(context, { text: botMessages.textOnly })
  return startRequest(context, message.text)
}

const answer = (context: Context, pending: PendingAction, input: Input): Promise<Reply> =>
  pending.intent === 'create_order'
    ? answerCreateOrder(context, pending, input)
    : answerOrderAction(context, pending, input)

function readTyped(pending: PendingAction, message: BotMessage): Input {
  if (!message.text) return { problem: botMessages.textOnly }
  // Sent before the question reached her (messages can be handled out of order), so it answers
  // something else. Telegram counts in seconds, and nobody reads and answers within the same one.
  if (!pending.askedAt || message.sentAt <= pending.askedAt) return {}

  const { options } = questionSchema.parse((pending.payload as { question: unknown }).question)
  const key = matchOption(options, message.text)
  return key ? { key } : { text: message.text }
}

/** Answers that only make sense for a question. With none waiting, they are not worth an LLM call. */
const BARE_ANSWERS = [
  'confirmar',
  'editar',
  'cancelar',
  'sim',
  'nao',
  'ainda nao',
  'sim, finalizar',
  'ainda falta',
  'ja estava pago',
  'vai pagar depois',
  'sim, cancelar',
  '✅',
  '✏',
  '❌',
  '⏳',
  '💰',
]

async function startRequest(context: Context, text: string): Promise<Reply> {
  const { env, db, message } = context
  if (BARE_ANSWERS.includes(fold(text))) {
    return finish(context, { text: botMessages.nothingPending })
  }

  const interpreted = await orUnavailable(askClaude(env, db, messagePrompt(text, message.sentAt)))
  if (interpreted === 'unavailable') return finish(context, { text: botMessages.llmUnavailable })
  switch (interpreted?.intent) {
    case 'create_order':
      return startCreateOrder(context, interpreted)
    case 'complete_order':
    case 'register_payment':
    case 'cancel_order':
      return startOrderAction(context, interpreted.intent, interpreted)
    case 'query_receivables':
      return listReceivables(context)
    case 'query_agenda':
      return listAgenda(context, interpreted)
    case 'several_orders':
      return finish(context, { text: botMessages.oneOrderAtATime })
    default:
      return finish(context, { text: botMessages.help })
  }
}
