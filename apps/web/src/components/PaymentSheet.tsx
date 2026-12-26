import { amountCentsSchema, formatCents, parseCents, saoPauloDate } from '@studio-am/shared'
import { useId, useRef, useState } from 'react'
import { type OrderAction, useOrderAction } from '../hooks/useOrderAction'
import { ptBR } from '../i18n/pt-BR'
import { errorMessage, isRefusal } from '../lib/api'
import { Button } from './Button'
import { Sheet } from './Sheet'

const text = ptBR.orderActions

/**
 * - `pay`: money received before the delivery; the status stays the same.
 * - `deliver`: delivered now, with or without money.
 * - `settle`: money received after the delivery.
 *
 * The last two ask whether it is all paid. She answers; the app never works it out from amounts.
 */
export type PaymentSheetMode = 'pay' | 'deliver' | 'settle'

interface PaymentSheetProps {
  id: string
  receivedCents: number
  mode: PaymentSheetMode
  onClose: () => void
}

export function PaymentSheet({ id, receivedCents, mode, onClose }: PaymentSheetProps) {
  const [amount, setAmount] = useState('')
  const [inputError, setInputError] = useState<string>()
  const inputId = useId()
  const errorId = useId()
  const orderAction = useOrderAction(id)
  // `disabled` only takes effect when React draws again, and a second tap can arrive before that. A
  // ref changes at once, so the same payment is never sent twice.
  const isSending = useRef(false)

  const send = (action: OrderAction) => {
    isSending.current = true
    orderAction.mutate(action, {
      onSuccess: onClose,
      onError: (error) => {
        // The payment may have been saved, and the API would accept it twice. Typing it again makes
        // her look first. Delivering and completing are safe: the API refuses a repeat.
        if (action.type === 'pay' && !isRefusal(error)) setAmount('')
      },
      onSettled: () => {
        isSending.current = false
      },
    })
  }

  const close = () => {
    // Closing would not stop a request already sent, so she has to see how it ends.
    if (!orderAction.isPending) onClose()
  }

  const submit = (type: OrderAction['type']) => {
    if (isSending.current) return
    orderAction.reset()
    const isBlank = amount.trim() === ''
    const cents = amountCentsSchema.safeParse(parseCents(amount))
    if (!isBlank && !cents.success) return setInputError(text.invalidAmount)
    const payment = cents.success
      ? { amountCents: cents.data, paidOn: saoPauloDate(new Date()) }
      : null

    if (type === 'pay') {
      if (!payment) return setInputError(text.missingAmount)
      return send({ type, payment })
    }
    if (type === 'complete' && !payment && receivedCents === 0) {
      return setInputError(text.nothingToComplete)
    }
    send({ type, payment })
  }

  const error = inputError ?? (orderAction.error && errorMessage(orderAction.error))

  return (
    <Sheet title={mode === 'deliver' ? text.deliverTitle : text.payTitle} onClose={close}>
      <p>
        {receivedCents > 0 ? text.registered(formatCents(receivedCents)) : text.nothingRegistered}
      </p>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          // By default the browser would reload the page. With two possible answers, the keyboard's
          // "Go" key must not pick one of them for her.
          event.preventDefault()
          if (mode === 'pay') submit('pay')
        }}
      >
        <div className="flex flex-col gap-2">
          <label htmlFor={inputId} className="font-semibold text-[15px]">
            {mode === 'deliver' ? text.receivedNow : text.howMuch}
          </label>
          <input
            id={inputId}
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value)
              setInputError(undefined)
            }}
            inputMode="decimal"
            autoComplete="off"
            placeholder={text.amountPlaceholder}
            aria-invalid={inputError !== undefined}
            aria-describedby={error ? errorId : undefined}
            className="min-h-13 rounded-[14px] border-[1.5px] border-border bg-surface px-4 text-base tabular-nums"
          />
        </div>
        {error && (
          <p id={errorId} role="alert" className="font-semibold text-[15px] text-danger">
            {error}
          </p>
        )}
        {mode === 'pay' ? (
          <Button type="submit" disabled={orderAction.isPending}>
            {orderAction.isPending ? text.saving : text.save}
          </Button>
        ) : (
          <fieldset disabled={orderAction.isPending} className="flex flex-col gap-2.5">
            <legend className="mb-2.5 font-semibold text-[15px]">
              {orderAction.isPending ? text.saving : text.fullyPaid}
            </legend>
            <div className="flex gap-2.5">
              <Button className="flex-1" onClick={() => submit('complete')}>
                {text.complete}
              </Button>
              <Button
                variant="soft"
                className="flex-1"
                onClick={() => submit(mode === 'deliver' ? 'deliver' : 'pay')}
              >
                {text.stillOwed}
              </Button>
            </div>
          </fieldset>
        )}
        <Button variant="secondary" disabled={orderAction.isPending} onClick={close}>
          {text.close}
        </Button>
      </form>
    </Sheet>
  )
}
