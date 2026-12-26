import { useQuery } from '@tanstack/react-query'
import { api, ensureOk } from '../lib/api'

/** The secret path of the calendar feed, or null when it is turned off on the server. */
export function useCalendarPath() {
  return useQuery({
    queryKey: ['calendar'],
    queryFn: async () => (await (await api.calendar.$get().then(ensureOk)).json()).path,
  })
}
