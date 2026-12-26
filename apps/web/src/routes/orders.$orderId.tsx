import { createFileRoute } from '@tanstack/react-router'
import { OrderDetailsView } from '../components/OrderDetailsView'
import { Screen } from '../components/Screen'
import { ptBR } from '../i18n/pt-BR'

// The $ marks a parameter: /orders/01JG… arrives here with orderId = '01JG…'.
export const Route = createFileRoute('/orders/$orderId')({ component: OrderPage })

function OrderPage() {
  const { orderId } = Route.useParams()

  return (
    <Screen title={ptBR.order.title} canGoBack>
      <OrderDetailsView id={orderId} />
    </Screen>
  )
}
