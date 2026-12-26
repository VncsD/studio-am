import { createFileRoute, useCanGoBack, useRouter } from '@tanstack/react-router'
import { EditCustomer } from '../components/EditCustomer'
import { Screen } from '../components/Screen'
import { ptBR } from '../i18n/pt-BR'

export const Route = createFileRoute('/settings_/customers_/$customerId')({
  component: EditCustomerPage,
})

function EditCustomerPage() {
  const { customerId } = Route.useParams()
  const router = useRouter()
  const canGoBack = useCanGoBack()

  return (
    <Screen title={ptBR.customers.edit} backTo="/settings/customers">
      <EditCustomer
        id={customerId}
        // Opened from the list or from an order: goes back to where she was.
        onDone={() =>
          canGoBack
            ? router.history.back()
            : router.navigate({ to: '/settings/customers', replace: true })
        }
      />
    </Screen>
  )
}
