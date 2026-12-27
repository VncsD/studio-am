import type { InterpretedMessage } from '@studio-am/shared'
import { listOrders } from '../db/orders'
import { resolveDate, resolveRange } from '../domain/due-date'
import type { Reply } from '../lib/telegram'
import { type Context, finish, sentOn } from './context'
import { botMessages } from './messages'
import { matchesName } from './question'

/**
 * The open orders, all of them or only those of the days she asked about. Read only, so there is
 * nothing to confirm.
 */
export async function listAgenda(
  context: Context,
  { dueDate, range, customerName }: InterpretedMessage,
): Promise<Reply> {
  const today = sentOn(context)
  const day = dueDate ? resolveDate(dueDate, today) : undefined
  if (dueDate && !day) return finish(context, { text: botMessages.createOrder.invalidDate })

  const days = day ? { from: day, to: day } : range ? resolveRange(range, today) : undefined
  const open = await listOrders(context.db, { ...days, status: 'open' })
  const orders = customerName
    ? open.filter(({ customer }) => matchesName(customer.name, customerName))
    : open
  return finish(context, { text: botMessages.agenda(orders, today, { days, customerName }) })
}
