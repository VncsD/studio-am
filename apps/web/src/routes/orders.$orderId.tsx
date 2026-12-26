import { createFileRoute } from '@tanstack/react-router'
import { OrderDetailsView } from '../components/OrderDetailsView'

// The $ marks a parameter: /orders/01JG… arrives here with orderId = '01JG…'.
export const Route = createFileRoute('/orders/$orderId')({ component: OpenOrder })

function OpenOrder() {
  const { orderId } = Route.useParams()

  // With `key`, another order is another component: an amount typed for one customer never stays on
  // the screen for the next.
  return <OrderDetailsView key={orderId} id={orderId} listPath="/orders" />
}
