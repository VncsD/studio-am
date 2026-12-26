import { createFileRoute, useCanGoBack, useRouter } from '@tanstack/react-router'
import { EditOrder } from '../components/EditOrder'
import { Screen } from '../components/Screen'
import { ptBR } from '../i18n/pt-BR'

// The _ after orders keeps this a screen of its own, instead of one drawn beside the list.
export const Route = createFileRoute('/orders_/$orderId/edit')({ component: EditOrderPage })

function EditOrderPage() {
  const { orderId } = Route.useParams()
  const router = useRouter()
  const canGoBack = useCanGoBack()

  return (
    <Screen title={ptBR.order.edit} backTo="/orders">
      <EditOrder
        id={orderId}
        onDone={() =>
          canGoBack
            ? router.history.back()
            : router.navigate({ to: '/orders/$orderId', params: { orderId }, replace: true })
        }
      />
    </Screen>
  )
}
