import { amountCentsSchema, formatCents, parseCents, saoPauloDate } from '@studio-am/shared'
import { useId, useState } from 'react'
import { useOrderAction } from '../hooks/useOrderAction'
import type { useRequestId } from '../hooks/useRequestId'
import { ptBR } from '../i18n/pt-BR'
import { errorMessage, type OrderDetails } from '../lib/api'
import { Button } from './Button'
import { Field } from './Field'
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
  order: OrderDetails
  /** Lives outside the sheet, so closing and opening it again does not lose the payment's id. */
  request: ReturnType<typeof useRequestId>
  mode: PaymentSheetMode
  onClose: () => void
}

export function PaymentSheet({ order, request, mode, onClose }: PaymentSheetProps) {
  const { id, receivedCents, payments } = order
  const [amount, setAmount] = useState('')
  const [inputError, setInputError] = useState<string>()
  const [sentId, setSentId] = useState<string>()
  const inputId = useId()
  const orderAction = useOrderAction(id)

  const close = () => {
    // Closing would not stop a request already sent, so she has to see how it ends.
    if (!orderAction.isPending) onClose()
  }

  const submit = (type: 'pay' | 'deliver' | 'complete') => {
    orderAction.reset()
    const isBlank = amount.trim() === ''
    const cents = amountCentsSchema.safeParse(parseCents(amount))
    if (!isBlank && !cents.success) return setInputError(text.invalidAmount)
    const payment = cents.success
      ? {
          // Only from the amount: with the date, trying again after midnight would be a new payment.
          id: request.idFor(cents.data),
          amountCents: cents.data,
          paidOn: saoPauloDate(new Date()),
        }
      : null
    setSentId(payment?.id)
    const onSuccess = () => {
      request.forget()
      onClose()
    }

    if (type === 'pay') {
      if (!payment) return setInputError(text.missingAmount)
      return orderAction.save({ type, payment }, onSuccess)
    }
    if (type === 'complete' && !payment && receivedCents === 0) {
      return setInputError(text.nothingToComplete)
    }
    orderAction.save({ type, payment }, onSuccess)
  }

  // The answer was lost, but the order reloaded with the payment in it: everything was saved.
  if (orderAction.error && payments.some((payment) => payment.id === sentId)) {
    const done = () => {
      request.forget()
      onClose()
    }
    return (
      <Sheet title={text.savedTitle} onClose={done}>
        <p role="status">{text.registered(formatCents(receivedCents))}</p>
        <Button onClick={done}>{text.close}</Button>
      </Sheet>
    )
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
        <Field
          id={inputId}
          label={mode === 'deliver' ? text.receivedNow : text.howMuch}
          error={error ?? undefined}
        >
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
            aria-describedby={error ? `${inputId}-error` : undefined}
            className="field tabular-nums"
          />
        </Field>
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
