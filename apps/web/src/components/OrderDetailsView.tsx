import { formatPhone } from '@studio-am/shared'
import { Link } from '@tanstack/react-router'
import { useOrder } from '../hooks/useOrder'
import { ptBR } from '../i18n/pt-BR'
import { ApiError } from '../lib/api'
import { shortDay } from '../lib/dates'
import { LoadError } from './LoadError'
import { OrderActions } from './OrderActions'
import { OrderPayments } from './OrderPayments'
import { StatusBadge } from './StatusBadge'

const linkClass = 'flex min-h-11 items-center font-semibold text-[15px] text-primary-strong'

interface OrderDetailsViewProps {
  id: string
  /** The list it was opened from. */
  listPath: '/orders' | '/receivables'
}

export function OrderDetailsView({ id, listPath }: OrderDetailsViewProps) {
  const { data: order, isPending, error } = useOrder(id)

  if (isPending) return <p className="text-muted-foreground">{ptBR.loading}</p>
  if (!order) {
    return error instanceof ApiError && error.code === 'order_not_found' ? (
      <p>{ptBR.order.notFound}</p>
    ) : (
      <LoadError />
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
        {order.customer.phone && (
          <p className="select-text text-[15px] text-muted-foreground tabular-nums">
            {ptBR.order.phone(formatPhone(order.customer.phone))}
          </p>
        )}
        <div className="flex flex-wrap gap-x-6">
          {order.status !== 'cancelled' && (
            <Link to="/orders/$orderId/edit" params={{ orderId: order.id }} className={linkClass}>
              {ptBR.order.edit}
            </Link>
          )}
          <Link
            to="/settings/customers/$customerId"
            params={{ customerId: order.customer.id }}
            className={linkClass}
          >
            {ptBR.customers.edit}
          </Link>
        </div>
      </section>
      <OrderPayments order={order} />
      <OrderActions order={order} listPath={listPath} />
    </>
  )
}
