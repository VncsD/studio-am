import { useState } from 'react'
import { useOrderAction } from '../hooks/useOrderAction'
import { ptBR } from '../i18n/pt-BR'
import { errorMessage, isRefusal } from '../lib/api'
import { Button } from './Button'
import { FieldError } from './FieldError'
import { Sheet } from './Sheet'

interface ConfirmActionProps {
  id: string
  type: 'cancel' | 'reopen'
  copy: Record<'action' | 'title' | 'confirm' | 'pending' | 'dismiss' | 'done', string>
  text: string
  /**
   * A prop, instead of the parent not rendering this at all: if the order changes while the sheet
   * is open, the sheet must stay to say that nothing was done.
   */
  isAllowed: boolean
  /** The order already is what this action leads to. */
  isDone: boolean
  onDone?: () => void
}

/** A discreet button for something hard to undo, which asks before doing it. */
export function ConfirmAction(props: ConfirmActionProps) {
  const { id, type, copy, text, isAllowed, isDone, onDone } = props
  const [isConfirming, setIsConfirming] = useState(false)
  const { save, isPending, error, reset } = useOrderAction(id)

  // The answer was lost, but the reloaded order shows that it worked.
  const wasDone = isDone && error !== null && !isRefusal(error)

  const close = () => {
    // Closing would not stop a request already sent, so she has to see how it ends.
    if (isPending) return
    setIsConfirming(false)
    reset()
    if (wasDone) onDone?.()
  }

  return (
    <>
      {isAllowed && (
        <button
          type="button"
          onClick={() => setIsConfirming(true)}
          className="min-h-11 font-semibold text-[15px] text-danger md:basis-full"
        >
          {copy.action}
        </button>
      )}
      {isConfirming && (
        <Sheet title={copy.title} onClose={close}>
          <p role={wasDone ? 'status' : undefined}>{wasDone ? copy.done : text}</p>
          {error && !wasDone && <FieldError>{errorMessage(error)}</FieldError>}
          {/* Once it is done, the order reloads as no longer allowed while still pending. */}
          {(isAllowed || isPending) && (
            <Button
              variant="danger"
              disabled={isPending}
              onClick={() =>
                save({ type }, () => {
                  setIsConfirming(false)
                  onDone?.()
                })
              }
            >
              {isPending ? copy.pending : copy.confirm}
            </Button>
          )}
          <Button variant="secondary" disabled={isPending} onClick={close}>
            {wasDone ? ptBR.orderActions.close : copy.dismiss}
          </Button>
        </Sheet>
      )}
    </>
  )
}
