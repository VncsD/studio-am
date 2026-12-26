import { saoPauloDate } from '@studio-am/shared'
import { useNavigate } from '@tanstack/react-router'
import { useCreateOrder } from '../hooks/useCreateOrder'
import { useRequestId } from '../hooks/useRequestId'
import { OrderForm } from './OrderForm'

export function NewOrder() {
  const navigate = useNavigate()
  const { idFor } = useRequestId()
  const { save, isPending, error } = useCreateOrder()

  return (
    <OrderForm
      isPending={isPending}
      error={error}
      onLeave={() => navigate({ to: '/orders' })}
      onSubmit={(values, customer) => {
        const { description, dueDate, duePeriod, deposit } = values
        save(
          {
            // From what she typed, not from `customer`: after a lost answer, a new customer may
            // already exist, and the same order would look like another one. No phone either, since
            // its field disappears in that case.
            id: idFor({ ...values, phone: undefined }),
            customer,
            description,
            dueDate,
            duePeriod,
            deposit: deposit
              ? { amountCents: deposit, paidOn: saoPauloDate(new Date()) }
              : undefined,
          },
          // `replace`: going back must not return to a form already sent.
          ({ id }) => navigate({ to: '/orders/$orderId', params: { orderId: id }, replace: true }),
        )
      }}
    />
  )
}
