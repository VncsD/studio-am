import type { ORDER_STATUSES } from '@studio-am/shared'
import { ptBR } from '../i18n/pt-BR'

type OrderStatus = (typeof ORDER_STATUSES)[number]

// Whole class names: Tailwind finds them by reading the source, so they cannot be built from parts.
const colors: Record<OrderStatus, string> = {
  open: 'bg-lavender-soft text-lavender-text',
  delivered: 'bg-peach-soft text-peach-text',
  completed: 'bg-primary-soft text-primary-strong',
  cancelled: 'bg-border text-muted-foreground',
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2.5 py-1 font-semibold text-[13px] ${colors[status]}`}
    >
      {ptBR.status[status]}
    </span>
  )
}
