import { createFileRoute } from '@tanstack/react-router'
import { CalendarSettings } from '../components/CalendarSettings'
import { Screen } from '../components/Screen'
import { ptBR } from '../i18n/pt-BR'

export const Route = createFileRoute('/settings')({ component: SettingsPage })

function SettingsPage() {
  return (
    <Screen title={ptBR.settings.title} backTo="/">
      <CalendarSettings />
    </Screen>
  )
}
