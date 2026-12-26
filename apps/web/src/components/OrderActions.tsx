import { useState } from 'react'
import { ptBR } from '../i18n/pt-BR'
import type { OrderDetails } from '../lib/api'
import { Button } from './Button'
import { PaymentSheet, type PaymentSheetMode } from './PaymentSheet'

type OrderActionsProps = Pick<OrderDetails, 'id' | 'status' | 'receivedCents'>

export function OrderActions({ id, status, receivedCents }: OrderActionsProps) {
  // Holds the mode from when the sheet opened. If the order changes meanwhile, the sheet stays as it
  // was and shows the API's refusal, instead of turning into another question.
  const [mode, setMode] = useState<PaymentSheetMode>()

  return (
    <>
      {status === 'open' && (
        <>
          <Button onClick={() => setMode('deliver')}>{ptBR.orderActions.deliver}</Button>
          <Button variant="secondary" onClick={() => setMode('pay')}>
            {ptBR.orderActions.pay}
          </Button>
        </>
      )}
      {status === 'delivered' && (
        <Button onClick={() => setMode('settle')}>{ptBR.orderActions.pay}</Button>
      )}
      {mode && (
        <PaymentSheet
          id={id}
          receivedCents={receivedCents}
          mode={mode}
          onClose={() => setMode(undefined)}
        />
      )}
    </>
  )
}
