import { createFileRoute } from '@tanstack/react-router'
import { Screen } from '../components/Screen'
import { ptBR } from '../i18n/pt-BR'

export const Route = createFileRoute('/')({ component: HomePage })

function HomePage() {
  return (
    <Screen title={ptBR.home.title}>
      <p className="text-muted-foreground">{ptBR.home.empty}</p>
    </Screen>
  )
}
