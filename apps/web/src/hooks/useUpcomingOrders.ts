import { useQuery } from '@tanstack/react-query'
import { api, ensureOk } from '../lib/api'
import { plusDays } from '../lib/dates'

/** Orders from today on, plus the open ones whose day has already passed. */
export function useUpcomingOrders(today: string) {
  return useQuery({
    // The key identifies the data in the cache: another day is another entry.
    queryKey: ['orders', 'upcoming', today],
    queryFn: async () => {
      const [upcoming, overdue] = await Promise.all([
        api.orders.$get({ query: { from: today } }).then(ensureOk),
        api.orders.$get({ query: { to: plusDays(today, -1), status: 'open' } }).then(ensureOk),
      ])
      return {
        upcoming: (await upcoming.json()).filter((order) => order.status !== 'cancelled'),
        overdue: await overdue.json(),
      }
    },
  })
}

type UpcomingOrders = NonNullable<ReturnType<typeof useUpcomingOrders>['data']>

/** What the list shows: a single day, or everything (overdue orders included) without one. */
export const ofDay = (orders: UpcomingOrders, day: string | undefined): UpcomingOrders =>
  day ? { overdue: [], upcoming: orders.upcoming.filter((order) => order.dueDate === day) } : orders
