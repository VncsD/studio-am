import { useState } from 'react'
import { useRequestId } from '../hooks/useRequestId'
import { ptBR } from '../i18n/pt-BR'
import type { OrderDetails } from '../lib/api'
import { Button } from './Button'
import { CancelOrder } from './CancelOrder'
import { ConfirmAction } from './ConfirmAction'
import { PaymentSheet, type PaymentSheetMode } from './PaymentSheet'

interface OrderActionsProps {
  order: OrderDetails
  listPath: '/orders' | '/receivables'
}

export function OrderActions({ order, listPath }: OrderActionsProps) {
  const { id, status } = order
  const request = useRequestId()
  // Holds the mode from when the sheet opened. If the order changes meanwhile, the sheet stays as it
  // was and shows the API's refusal, instead of turning into another question.
  const [mode, setMode] = useState<PaymentSheetMode>()

  return (
    <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap">
      {status === 'open' && (
        <>
          <Button className="md:grow md:basis-56" onClick={() => setMode('deliver')}>
            {ptBR.orderActions.deliver}
          </Button>
          <Button
            variant="secondary"
            className="md:grow md:basis-56"
            onClick={() => setMode('pay')}
          >
            {ptBR.orderActions.pay}
          </Button>
        </>
      )}
      {status === 'delivered' && (
        <Button className="md:grow md:basis-56" onClick={() => setMode('settle')}>
          {ptBR.orderActions.pay}
        </Button>
      )}
      {mode && (
        <PaymentSheet
          order={order}
          request={request}
          mode={mode}
          onClose={() => setMode(undefined)}
        />
      )}
      <CancelOrder order={order} listPath={listPath} />
      <ConfirmAction
        id={id}
        type="reopen"
        copy={ptBR.reopenOrder}
        text={ptBR.reopenOrder.text}
        isAllowed={status === 'completed'}
        isDone={status === 'delivered'}
      />
    </div>
  )
}
