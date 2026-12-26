import type { Payment } from '@studio-am/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, ensureOk } from '../lib/api'

export type OrderAction =
  | { type: 'pay'; payment: Payment }
  /** `null` says out loud that nothing was received at that moment. */
  | { type: 'deliver' | 'complete'; payment: Payment | null }

export function useOrderAction(id: string) {
  const queryClient = useQueryClient()
  const order = api.orders[':id']
  const param = { id }

  return useMutation({
    mutationFn: async (action: OrderAction): Promise<void> => {
      if (action.type === 'pay') {
        await order.payments.$post({ param, json: action.payment }).then(ensureOk)
      } else {
        await order[action.type].$post({ param, json: { payment: action.payment } }).then(ensureOk)
      }
    },
    // Also after an error: the order may have changed elsewhere, or been saved without an answer.
    onSettled: (_data, error) => {
      const reloaded = queryClient.invalidateQueries({ queryKey: ['orders'] })
      // Returning the promise keeps the action pending until the new data is on the screen. Closing
      // over the old amounts would look like nothing was saved. An error is shown right away.
      return error ? undefined : reloaded
    },
  })
}
