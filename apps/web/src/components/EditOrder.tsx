import { useOrder } from '../hooks/useOrder'
import { useOrderAction } from '../hooks/useOrderAction'
import { ptBR } from '../i18n/pt-BR'
import { LoadError } from './LoadError'
import { OrderForm } from './OrderForm'

export function EditOrder({ id, onDone }: { id: string; onDone: () => void }) {
  const { data: order, isPending, refetch } = useOrder(id)
  const orderAction = useOrderAction(id)

  if (isPending) return <p className="text-muted-foreground">{ptBR.loading}</p>
  if (!order) return <LoadError onRetry={() => refetch()} />

  return (
    <OrderForm
      order={order}
      isPending={orderAction.isPending}
      error={orderAction.error}
      onLeave={onDone}
      onSubmit={(values, customer, changed) => {
        // Only what she changed: the rest may have been edited elsewhere since this screen opened.
        const details = {
          customer: changed.customerName ? customer : undefined,
          description: changed.description ? values.description : undefined,
          dueDate: changed.dueDate ? values.dueDate : undefined,
          duePeriod: changed.duePeriod ? values.duePeriod : undefined,
        }
        if (Object.values(details).every((value) => value === undefined)) return onDone()
        orderAction.save({ type: 'edit', details }, onDone)
      }}
    />
  )
}
