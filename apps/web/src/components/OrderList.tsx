import { useUpcomingOrders } from '../hooks/useUpcomingOrders'
import { ptBR } from '../i18n/pt-BR'
import { dayTitle, shortDay } from '../lib/dates'
import { LoadError } from './LoadError'
import { OrderCard } from './OrderCard'
import { OrderGroup } from './OrderGroup'

interface OrderListProps {
  today: string
  /** Only this day, or every coming day when undefined. */
  day: string | undefined
}

export function OrderList({ today, day }: OrderListProps) {
  const { data, isPending, isError, refetch } = useUpcomingOrders(today)

  if (isPending) return <p className="text-muted-foreground">{ptBR.loading}</p>
  // With data already on screen, a failed refresh keeps showing it.
  if (isError && !data) return <LoadError onRetry={() => refetch()} />

  const orders = day ? data.upcoming.filter((order) => order.dueDate === day) : data.upcoming
  const overdue = day ? [] : data.overdue
  // The API already sorts by day and period, so the groups come out in order.
  const days = Map.groupBy(orders, (order) => order.dueDate)

  if (orders.length === 0 && overdue.length === 0) {
    return <p className="text-muted-foreground">{day ? ptBR.orders.emptyDay : ptBR.orders.empty}</p>
  }

  return (
    <>
      {overdue.length > 0 && (
        <OrderGroup title={ptBR.orders.overdue}>
          {overdue.map((order) => (
            <OrderCard key={order.id} order={order} day={shortDay(order.dueDate)} />
          ))}
        </OrderGroup>
      )}
      {[...days].map(([date, group]) => (
        <OrderGroup key={date} title={dayTitle(date, today)}>
          {group.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </OrderGroup>
      ))}
    </>
  )
}
