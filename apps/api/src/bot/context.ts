// What every conversation of the bot shares.
import { type InterpretedMessage, saoPauloDate } from '@studio-am/shared'
import { ulid } from 'ulid'
import type { Db } from '../db/client'
import { processed } from '../db/messages'
import { askNext, openAction, type PendingAction } from '../db/pending-actions'
import { saveAll, type Write } from '../db/save'
import { LlmUnavailable } from '../lib/llm'
import type { BotMessage, Reply } from '../lib/telegram'
import { type Question, toReply } from './question'

export interface Context {
  env: Env
  db: Db
  message: BotMessage
  /** The id of the message in `processed_messages`. */
  id: string
}

/** What she did with the question: chose an option, typed something else, or neither. */
export type Input =
  | { key: string }
  | { text: string }
  /** It cannot be an answer. `problem` says why, when there is something to say. */
  | { problem?: string }

/** The day she sent the message, in São Paulo. */
export const sentOn = ({ message }: Context): string => saoPauloDate(new Date(message.sentAt))

/** Saves that the message was handled, with everything it changes. */
export async function finish(
  { db, id }: Context,
  reply: Reply,
  writes: Write[] = [],
): Promise<Reply> {
  await saveAll(db, [...writes, processed(db, id, reply)], {})
  return reply
}

/** The first question of a conversation. */
export function open(
  context: Context,
  intent: string,
  state: { question: Question },
): Promise<Reply> {
  const { db, message, id: messageId } = context
  const questionId = ulid()
  return finish(
    context,
    toReply(state.question, questionId),
    openAction(db, { chatId: message.chatId, messageId, intent, questionId, payload: state }),
  )
}

/** Moves on to another question. */
export function ask(
  context: Context,
  pending: PendingAction,
  state: { question: Question },
  before?: string,
): Promise<Reply> {
  const questionId = ulid()
  return finish(context, toReply(state.question, questionId, before), [
    askNext(context.db, pending.id, questionId, state),
  ])
}

/** Asks the same thing again. Nothing changes, so the buttons she already has still work. */
export const repeat = (
  context: Context,
  pending: PendingAction,
  state: { question: Question },
  before: string,
): Promise<Reply> => finish(context, toReply(state.question, pending.questionId, before))

/** A failure that passes goes on, so that the queue tries again. */
export async function orUnavailable(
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
