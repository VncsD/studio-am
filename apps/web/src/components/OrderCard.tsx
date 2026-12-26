import { formatCents, formatPhone } from '@studio-am/shared'
import { Link } from '@tanstack/react-router'
import { ptBR } from '../i18n/pt-BR'
import type { OrderSummary } from '../lib/api'
import { StatusBadge } from './StatusBadge'

interface OrderCardProps {
  order: OrderSummary
  /** Shown before the period, for lists that mix several days. */
  day?: string
  /** The list it is in: the order opens beside that same list. */
  to?: '/orders/$orderId' | '/receivables/$orderId'
}

export function OrderCard({ order, day, to = '/orders/$orderId' }: OrderCardProps) {
  const isReceivable = to === '/receivables/$orderId'
  const paid =
    order.receivedCents > 0
      ? ptBR.orders.paid(formatCents(order.receivedCents))
      : ptBR.orders.nothingPaid

  return (
    <Link
      to={to}
      params={{ orderId: order.id }}
      // Keeps the day filter.
      search={true}
      // The open order is marked only where it shows beside the list.
      activeOptions={{ includeSearch: false }}
      className="flex flex-col gap-1.5 rounded-2xl border border-border bg-surface px-4 py-3.5 hover:border-primary lg:aria-[current=page]:border-primary lg:aria-[current=page]:bg-primary-soft lg:aria-[current=page]:ring-1 lg:aria-[current=page]:ring-primary"
    >
      <div className="flex items-center justify-between gap-2.5">
        <h3 className="min-w-0 break-words font-sans font-semibold text-[17px]">
          {order.customer.name}
        </h3>
        <StatusBadge status={order.status} />
      </div>
      {isReceivable && order.customer.phone && (
        <p className="font-semibold text-[15px] tabular-nums">
          {formatPhone(order.customer.phone)}
        </p>
      )}
      <p className="break-words text-[15px]">{order.description}</p>
      <p className="text-muted-foreground text-sm tabular-nums">
        {[day, ptBR.period[order.duePeriod], paid].filter(Boolean).join(' · ')}
      </p>
    </Link>
  )
}
