import { Navigate } from '@tanstack/react-router'
import { useIsDesktop } from '../hooks/useIsDesktop'
import { ptBR } from '../i18n/pt-BR'

interface OpenFirstOrderProps {
  to: '/orders/$orderId' | '/receivables/$orderId'
  /** The first order of the list, once loaded. */
  firstId: string | undefined
  isPending: boolean
}

/**
 * On desktop the space beside the list is never empty: the first order opens by itself. It changes
 * the URL instead of just drawing that order, so that the screen does not jump to another customer
 * when the order she is working on leaves the list.
 */
export function OpenFirstOrder({ to, firstId, isPending }: OpenFirstOrderProps) {
  const isDesktop = useIsDesktop()

  if (!isDesktop || isPending) return null
  if (!firstId) return <p className="text-muted-foreground">{ptBR.order.none}</p>
  return <Navigate to={to} params={{ orderId: firstId }} search={true} replace />
}
