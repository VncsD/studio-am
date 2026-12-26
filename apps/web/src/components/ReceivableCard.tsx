import { formatCents, formatPhone } from '@studio-am/shared'
import { Link } from '@tanstack/react-router'
import { ptBR } from '../i18n/pt-BR'
import type { OrderSummary } from '../lib/api'
import { shortDay } from '../lib/dates'

export function ReceivableCard({ order }: { order: OrderSummary }) {
  const { customer, receivedCents } = order

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-col gap-1">
        <h2 className="break-words text-lg">{customer.name}</h2>
        {/* Outside any link, so that she can press and hold to copy it. */}
        {customer.phone && (
          <p className="select-text font-semibold tabular-nums">{formatPhone(customer.phone)}</p>
        )}
        <p className="break-words text-[15px]">
          {order.description} · {shortDay(order.dueDate)}
        </p>
      </div>
      <p className="rounded-xl bg-peach-soft px-3.5 py-3 font-semibold text-peach-text tabular-nums">
        {receivedCents > 0
          ? ptBR.orderActions.registered(formatCents(receivedCents))
          : ptBR.orderActions.nothingRegistered}
      </p>
      <Link
        to="/receivables/$orderId"
        params={{ orderId: order.id }}
        className="grid min-h-13 place-items-center rounded-[14px] border-[1.5px] border-primary font-semibold text-primary-strong"
      >
        {ptBR.receivables.open}
      </Link>
    </article>
  )
}
