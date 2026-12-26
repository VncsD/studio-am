import { formatCents } from '@studio-am/shared'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useCancelOrder } from '../hooks/useCancelOrder'
import { ptBR } from '../i18n/pt-BR'
import { errorMessage } from '../lib/api'
import { Sheet } from './Sheet'

interface CancelOrderProps {
  id: string
  receivedCents: number
  /**
   * A prop, instead of the parent not rendering this at all: if the order changes while the sheet
   * is open, the sheet must stay to say that nothing was cancelled.
   */
  isAllowed: boolean
}

export function CancelOrder({ id, receivedCents, isAllowed }: CancelOrderProps) {
  const [isConfirming, setIsConfirming] = useState(false)
  const navigate = useNavigate()
  const cancelOrder = useCancelOrder(id)

  const close = () => {
    // Closing would not stop a request already sent, so she has to see how it ends.
    if (cancelOrder.isPending) return
    setIsConfirming(false)
    cancelOrder.reset()
  }

  return (
    <>
      {isAllowed && (
        <button
          type="button"
          onClick={() => setIsConfirming(true)}
          className="min-h-11 font-semibold text-[15px] text-danger"
        >
          {ptBR.cancelOrder.action}
        </button>
      )}
      {isConfirming && (
        <Sheet title={ptBR.cancelOrder.title} onClose={close}>
          <p>
            {ptBR.cancelOrder.text}
            {receivedCents > 0 && ` ${ptBR.cancelOrder.paid(formatCents(receivedCents))}`}
          </p>
          {cancelOrder.isError && (
            <p role="alert" className="font-semibold text-[15px] text-danger">
              {errorMessage(cancelOrder.error)}
            </p>
          )}
          {isAllowed && (
            <button
              type="button"
              // Blocked while the request is running, so a double tap sends it once.
              disabled={cancelOrder.isPending}
              onClick={() =>
                cancelOrder.mutate(undefined, {
                  // `replace`: going back must not return to a cancelled order.
                  onSuccess: () => navigate({ to: '/orders', replace: true }),
                })
              }
              className="min-h-13 rounded-[14px] bg-danger px-5 font-semibold text-white disabled:opacity-60"
            >
              {cancelOrder.isPending ? ptBR.cancelOrder.pending : ptBR.cancelOrder.confirm}
            </button>
          )}
          <button
            type="button"
            disabled={cancelOrder.isPending}
            onClick={close}
            className="min-h-13 rounded-[14px] border-[1.5px] border-primary bg-surface px-5 font-semibold text-primary-strong disabled:opacity-60"
          >
            {ptBR.cancelOrder.dismiss}
          </button>
        </Sheet>
      )}
    </>
  )
}
