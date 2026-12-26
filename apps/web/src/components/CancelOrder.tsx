import { canCancel, formatCents } from '@studio-am/shared'
import { useNavigate } from '@tanstack/react-router'
import { ptBR } from '../i18n/pt-BR'
import type { OrderDetails } from '../lib/api'
import { ConfirmAction } from './ConfirmAction'

const copy = ptBR.cancelOrder

interface CancelOrderProps {
  order: OrderDetails
  listPath: '/orders' | '/receivables'
}

export function CancelOrder({ order, listPath }: CancelOrderProps) {
  const navigate = useNavigate()
  const { id, receivedCents } = order

  return (
    <ConfirmAction
      id={id}
      type="cancel"
      copy={copy}
      text={receivedCents > 0 ? `${copy.text} ${copy.paid(formatCents(receivedCents))}` : copy.text}
      isAllowed={canCancel(order)}
      isDone={order.status === 'cancelled'}
      // `replace`: going back must not return to a cancelled order.
      onDone={() => navigate({ to: listPath, replace: true })}
    />
  )
}
