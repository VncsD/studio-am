import { createFileRoute, Outlet, useParams } from '@tanstack/react-router'
import { ReceivableList } from '../components/ReceivableList'
import { SplitScreen } from '../components/SplitScreen'
import { ptBR } from '../i18n/pt-BR'

export const Route = createFileRoute('/receivables')({ component: ReceivablesPage })

function ReceivablesPage() {
  const { orderId } = useParams({ strict: false })

  return (
    <SplitScreen
      title={ptBR.receivables.title}
      subtitle={ptBR.receivables.subtitle}
      path="/receivables"
      isOrderOpen={orderId !== undefined}
      list={<ReceivableList />}
    >
      <Outlet />
    </SplitScreen>
  )
}
