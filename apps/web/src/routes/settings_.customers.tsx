import { createFileRoute } from '@tanstack/react-router'
import { CustomerList } from '../components/CustomerList'
import { Screen } from '../components/Screen'
import { ptBR } from '../i18n/pt-BR'

// Under /settings, so that Ajustes stays highlighted in the menu.
export const Route = createFileRoute('/settings_/customers')({ component: CustomersPage })

function CustomersPage() {
  return (
    <Screen title={ptBR.customers.title} backTo="/settings">
      <CustomerList />
    </Screen>
  )
}
