import { useReceivables } from '../hooks/useReceivables'
import { ptBR } from '../i18n/pt-BR'
import { LoadError } from './LoadError'
import { ReceivableCard } from './ReceivableCard'

export function ReceivableList() {
  const { data: orders, isPending, refetch } = useReceivables()

  if (isPending) return <p className="text-muted-foreground">{ptBR.loading}</p>
  if (!orders) return <LoadError onRetry={() => refetch()} />
  if (orders.length === 0) return <p className="py-6 text-center">{ptBR.receivables.empty}</p>
  return orders.map((order) => <ReceivableCard key={order.id} order={order} />)
}
