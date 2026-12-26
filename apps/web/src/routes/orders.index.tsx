import { calendarDateSchema } from '@studio-am/shared'
import { createFileRoute } from '@tanstack/react-router'
import { DayStrip } from '../components/DayStrip'
import { OrderList } from '../components/OrderList'
import { Screen } from '../components/Screen'
import { useToday } from '../hooks/useToday'
import { ptBR } from '../i18n/pt-BR'

export const Route = createFileRoute('/orders/')({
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

  return (
    <Screen title={ptBR.orders.title} header={<DayStrip today={today} selected={day} />}>
      <OrderList today={today} day={day} />
    </Screen>
  )
}
