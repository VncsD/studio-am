import { calendarDateSchema } from '@studio-am/shared'
import { createFileRoute, Outlet, useParams } from '@tanstack/react-router'
import { DayStrip } from '../components/DayStrip'
import { OrderList } from '../components/OrderList'
import { SplitScreen } from '../components/SplitScreen'
import { useToday } from '../hooks/useToday'
import { ptBR } from '../i18n/pt-BR'

export const Route = createFileRoute('/orders')({
  // The selected day lives in the URL (?day=2026-12-27), so it survives leaving and coming back.
  // Anyone can type a URL, hence the validation: an invalid day counts as none.
  // `day` must be returned even when undefined: a missing key would let the raw value through.
  validateSearch: (search: Record<string, unknown>): { day?: string } => ({
    day: calendarDateSchema.safeParse(search.day).data,
  }),
  component: OrdersPage,
})

function OrdersPage() {
  const today = useToday()
  const { day } = Route.useSearch()

  const { orderId } = useParams({ strict: false })

  return (
    <SplitScreen
      title={ptBR.orders.title}
      header={<DayStrip today={today} selected={day} />}
      path="/orders"
      isOrderOpen={orderId !== undefined}
      list={<OrderList today={today} day={day} />}
    >
      {/* The child route: an open order (orders.$orderId.tsx) or none (orders.index.tsx). */}
      <Outlet />
    </SplitScreen>
  )
}
