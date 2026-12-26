import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, ensureOk } from '../lib/api'

/** A query reads and may run at any time; a mutation changes data and only runs when called. */
export function useCancelOrder(id: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => api.orders[':id'].cancel.$post({ param: { id } }).then(ensureOk),
    // Every key starting with 'orders' is now out of date: the list and the details load again.
    // Also after an error, since a refusal usually means the order had already changed.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] })
    },
  })
}
