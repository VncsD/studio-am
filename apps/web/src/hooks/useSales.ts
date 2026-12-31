import { useQuery } from '@tanstack/react-query'
import { api, ensureOk } from '../lib/api'

/** The sales of every month, and how many customers exist. */
export function useSales() {
  return useQuery({
    queryKey: ['sales'],
    queryFn: async () => (await api.sales.$get().then(ensureOk)).json(),
  })
}
