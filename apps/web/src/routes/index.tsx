import { createFileRoute, Link } from '@tanstack/react-router'
import { ChevronRight, Settings } from 'lucide-react'
import { Screen } from '../components/Screen'
import { ptBR } from '../i18n/pt-BR'

export const Route = createFileRoute('/')({ component: HomePage })

function HomePage() {
  return (
    <Screen title={ptBR.home.title}>
      <p className="text-muted-foreground">{ptBR.home.empty}</p>
      <Link
        to="/settings"
        className="flex min-h-15 w-full max-w-160 items-center gap-3 rounded-2xl border border-border bg-surface px-4 font-semibold"
      >
        <Settings aria-hidden="true" className="text-primary" />
        <span className="flex-1">{ptBR.settings.title}</span>
        <ChevronRight aria-hidden="true" className="text-muted-foreground" />
      </Link>
    </Screen>
  )
}
