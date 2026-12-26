import { useReceivables } from '../hooks/useReceivables'
import { ptBR } from '../i18n/pt-BR'
import { shortDay } from '../lib/dates'
import { LoadError } from './LoadError'
import { OrderCard } from './OrderCard'
import { ReceivableCard } from './ReceivableCard'

export function ReceivableList() {
  const { data: orders, isPending, refetch } = useReceivables()

  if (isPending) return <p className="text-muted-foreground">{ptBR.loading}</p>
  if (!orders) return <LoadError onRetry={() => refetch()} />
  if (orders.length === 0) return <p className="py-6 text-center">{ptBR.receivables.empty}</p>
  return (
    <>
      {/* On a phone, a bigger card with the number ready to copy. */}
      <div className="flex flex-col gap-5 md:hidden">
        {orders.map((order) => (
          <ReceivableCard key={order.id} order={order} />
        ))}
      </div>
      <div className="hidden gap-2.5 md:grid md:grid-cols-2 lg:grid-cols-1">
        {orders.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            day={shortDay(order.dueDate)}
            to="/receivables/$orderId"
          />
        ))}
      </div>
    </>
  )
}
