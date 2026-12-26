import type { CorrectPayments, Payment, UpdateOrder } from '@studio-am/shared'
import { api, ensureOk } from '../lib/api'
import { useSave } from './useSave'

export type OrderAction =
  | { type: 'pay'; payment: Payment }
  /** `null` says out loud that nothing was received at that moment. */
  | { type: 'deliver' | 'complete'; payment: Payment | null }
  | { type: 'cancel' | 'reopen' }
  | { type: 'correct'; payments: CorrectPayments['payments'] }
  | { type: 'edit'; details: UpdateOrder }

export function useOrderAction(id: string) {
  const order = api.orders[':id']
  const param = { id }

  return useSave(async (action: OrderAction): Promise<void> => {
    switch (action.type) {
      case 'pay':
        await order.payments.$post({ param, json: action.payment }).then(ensureOk)
        break
      case 'deliver':
      case 'complete':
        await order[action.type].$post({ param, json: { payment: action.payment } }).then(ensureOk)
        break
      case 'cancel':
      case 'reopen':
        await order[action.type].$post({ param }).then(ensureOk)
        break
      case 'correct':
        await order.payments.$patch({ param, json: { payments: action.payments } }).then(ensureOk)
        break
      case 'edit':
        await order.$patch({ param, json: action.details }).then(ensureOk)
        break
    }
  })
}
