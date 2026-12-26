import { useQuery } from '@tanstack/react-query'
import { api, ensureOk } from '../lib/api'

/** Orders delivered and not fully paid, oldest first. */
export function useReceivables() {
  return useQuery({
    queryKey: ['receivables'],
    queryFn: async () => (await api.receivables.$get().then(ensureOk)).json(),
  })
}
