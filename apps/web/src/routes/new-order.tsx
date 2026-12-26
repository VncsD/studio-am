import { createFileRoute } from '@tanstack/react-router'
import { Screen } from '../components/Screen'
import { ptBR } from '../i18n/pt-BR'

export const Route = createFileRoute('/new-order')({ component: NewOrderPage })

function NewOrderPage() {
  return (
    <Screen title={ptBR.newOrder.title}>
      <p className="text-muted-foreground">{ptBR.underConstruction}</p>
    </Screen>
  )
}
