import { createFileRoute } from '@tanstack/react-router'
import { ReceivableList } from '../components/ReceivableList'
import { Screen } from '../components/Screen'
import { ptBR } from '../i18n/pt-BR'

export const Route = createFileRoute('/receivables')({ component: ReceivablesPage })

function ReceivablesPage() {
  return (
    <Screen title={ptBR.receivables.title} subtitle={ptBR.receivables.subtitle}>
      <ReceivableList />
    </Screen>
  )
}
