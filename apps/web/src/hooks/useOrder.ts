import { useQuery } from '@tanstack/react-query'
import { api, ensureOk } from '../lib/api'

export function useOrder(id: string) {
  return useQuery({
    queryKey: ['orders', 'details', id],
    queryFn: async () => {
      const response = await api.orders[':id'].$get({ param: { id } }).then(ensureOk)
      return response.json()
    },
  })
}
