import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { OpenFirstOrder } from '../components/OpenFirstOrder'
import { useToday } from '../hooks/useToday'
import { ofDay, useUpcomingOrders } from '../hooks/useUpcomingOrders'

export const Route = createFileRoute('/orders/')({ component: NoOrderOpen })

const parent = getRouteApi('/orders')

function NoOrderOpen() {
  const { day } = parent.useSearch()
  // The same query as the list, so it comes from the cache and not from another request.
  const { data, isPending } = useUpcomingOrders(useToday())
  const shown = data && ofDay(data, day)

  return (
    <OpenFirstOrder
      to="/orders/$orderId"
      firstId={(shown?.overdue[0] ?? shown?.upcoming[0])?.id}
      isPending={isPending}
    />
  )
}
