import { canCancel } from '@studio-am/shared'
import { useOrder } from '../hooks/useOrder'
import { ptBR } from '../i18n/pt-BR'
import { ApiError } from '../lib/api'
import { shortDay } from '../lib/dates'
import { CancelOrder } from './CancelOrder'
import { LoadError } from './LoadError'
import { OrderActions } from './OrderActions'
import { OrderPayments } from './OrderPayments'
import { StatusBadge } from './StatusBadge'

export function OrderDetailsView({ id }: { id: string }) {
  const { data: order, isPending, error, refetch } = useOrder(id)

  if (isPending) return <p className="text-muted-foreground">{ptBR.loading}</p>
  if (!order) {
    return error instanceof ApiError && error.code === 'order_not_found' ? (
      <p>{ptBR.order.notFound}</p>
    ) : (
      <LoadError onRetry={() => refetch()} />
    )
  }

  return (
    <>
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2.5">
          <h2 className="min-w-0 break-words text-[26px]">{order.customer.name}</h2>
          <StatusBadge status={order.status} />
        </div>
        <p className="break-words text-[17px]">{order.description}</p>
        <p className="text-[15px] text-muted-foreground">
          {ptBR.order.due(`${shortDay(order.dueDate)} · ${ptBR.period[order.duePeriod]}`)}
        </p>
      </section>
      <OrderPayments payments={order.payments} receivedCents={order.receivedCents} />
      <div className="flex flex-col gap-2.5">
        <OrderActions id={order.id} status={order.status} receivedCents={order.receivedCents} />
        <CancelOrder
          id={order.id}
          receivedCents={order.receivedCents}
          isAllowed={canCancel(order)}
        />
      </div>
    </>
  )
}
