import { formatCents } from '@studio-am/shared'
import { Link } from '@tanstack/react-router'
import { ptBR } from '../i18n/pt-BR'
import type { OrderSummary } from '../lib/api'
import { StatusBadge } from './StatusBadge'

interface OrderCardProps {
  order: OrderSummary
  /** Shown before the period, for lists that mix several days. */
  day?: string
}

export function OrderCard({ order, day }: OrderCardProps) {
  const paid =
    order.receivedCents > 0
      ? ptBR.orders.paid(formatCents(order.receivedCents))
      : ptBR.orders.nothingPaid

  return (
    <Link
      to="/orders/$orderId"
      params={{ orderId: order.id }}
      className="flex flex-col gap-1.5 rounded-2xl border border-border bg-surface px-4 py-3.5"
    >
      <div className="flex items-center justify-between gap-2.5">
        <h3 className="min-w-0 break-words font-sans font-semibold text-[17px]">
          {order.customer.name}
        </h3>
        <StatusBadge status={order.status} />
      </div>
      <p className="break-words text-[15px]">{order.description}</p>
      <p className="text-muted-foreground text-sm tabular-nums">
        {[day, ptBR.period[order.duePeriod], paid].filter(Boolean).join(' · ')}
      </p>
    </Link>
  )
}
