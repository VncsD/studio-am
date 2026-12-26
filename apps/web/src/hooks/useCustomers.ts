import { useQuery } from '@tanstack/react-query'
import { api, ensureOk } from '../lib/api'

export function useCustomers() {
  return useQuery({
    queryKey: ['customers'],
    queryFn: async () => (await api.customers.$get().then(ensureOk)).json(),
  })
}
