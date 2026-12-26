import { createFileRoute } from '@tanstack/react-router'
import { Screen } from '../components/Screen'
import { ptBR } from '../i18n/pt-BR'

export const Route = createFileRoute('/orders')({ component: OrdersPage })

function OrdersPage() {
  return (
    <Screen title={ptBR.orders.title}>
      <p className="text-muted-foreground">{ptBR.underConstruction}</p>
    </Screen>
  )
}
