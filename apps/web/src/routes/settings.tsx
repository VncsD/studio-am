import { createFileRoute, Link } from '@tanstack/react-router'
import { ChevronRight, Users } from 'lucide-react'
import { CalendarSettings } from '../components/CalendarSettings'
import { Screen } from '../components/Screen'
import { ptBR } from '../i18n/pt-BR'

export const Route = createFileRoute('/settings')({ component: SettingsPage })

function SettingsPage() {
  return (
    <Screen title={ptBR.settings.title}>
      <Link
        to="/settings/customers"
        className="flex min-h-15 w-full max-w-160 shrink-0 items-center gap-3 rounded-2xl border border-border bg-surface px-4 font-semibold"
      >
        <Users aria-hidden="true" className="text-primary" />
        <span className="flex-1">{ptBR.customers.title}</span>
        <ChevronRight aria-hidden="true" className="text-muted-foreground" />
      </Link>
      <CalendarSettings />
    </Screen>
  )
}
