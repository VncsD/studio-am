import { amountCentsSchema, formatCents, parseCents } from '@studio-am/shared'
import { useId, useState } from 'react'
import { useOrderAction } from '../hooks/useOrderAction'
import { ptBR } from '../i18n/pt-BR'
import { errorMessage, type OrderDetails } from '../lib/api'
import { shortDay } from '../lib/dates'
import { Button } from './Button'
import { Field } from './Field'
import { FieldError } from './FieldError'
import { Sheet } from './Sheet'

const text = ptBR.correctPayments

/** 9000 as "90,00", ready to be typed over. */
const toInput = (cents: number) => formatCents(cents).replace(/^R\$\s*/, '')

export function CorrectPaymentsSheet({
  order: { id, status, payments },
  onClose,
}: {
  order: OrderDetails
  onClose: () => void
}) {
  /**
   * Only what she touched, by payment id: the new text, or `null` to remove the payment. The others
   * (`undefined`) follow the order, so an old amount is never sent back over a newer one.
   */
  const [changes, setChanges] = useState<Record<string, string | null | undefined>>({})
  const [formError, setFormError] = useState<string>()
  const formId = useId()
  const { save, isPending, error, reset } = useOrderAction(id)

  const change = (paymentId: string, value: string | null | undefined) => {
    setChanges((current) => ({ ...current, [paymentId]: value }))
    setFormError(undefined)
    reset()
  }
  const close = () => {
    if (!isPending) onClose()
  }

  const submit = () => {
    const corrected = payments.map((payment) => {
      const value = changes[payment.id]
      if (value === undefined) return { ...payment, isChanged: false }
      if (value === null) return { ...payment, amountCents: 0, isChanged: true }
      const cents = amountCentsSchema.safeParse(parseCents(value)).data
      return { ...payment, amountCents: cents, isChanged: cents !== payment.amountCents }
    })
    if (corrected.some(({ amountCents }) => amountCents === undefined)) {
      return setFormError(ptBR.orderActions.invalidAmount)
    }
    if (status === 'completed' && corrected.every(({ amountCents }) => amountCents === 0)) {
      return setFormError(text.nothingLeft)
    }
    const corrections = corrected
      .filter(({ isChanged }) => isChanged)
      .map(({ id, amountCents }) =>
        amountCents ? { id, amountCents } : { id, remove: true as const },
      )
    if (corrections.length === 0) return onClose()
    save({ type: 'correct', payments: corrections }, onClose)
  }

  const message = formError ?? (error && errorMessage(error))

  return (
    <Sheet title={text.title} onClose={close}>
      {status === 'completed' && <p>{text.cashBook}</p>}
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        {payments.map((payment) => {
          const value = changes[payment.id]
          const inputId = `${formId}-${payment.id}`
          const label = `${ptBR.paymentKind[payment.kind]} · ${shortDay(payment.paidOn)}`
          return (
            <Field key={payment.id} id={inputId} label={label}>
              <div className="flex gap-2.5">
                <input
                  id={inputId}
                  value={value === null ? text.removed : (value ?? toInput(payment.amountCents))}
                  disabled={value === null || isPending}
                  onChange={(event) => change(payment.id, event.target.value)}
                  inputMode="decimal"
                  autoComplete="off"
                  className="field min-w-0 flex-1 tabular-nums disabled:text-muted-foreground"
                />
                <button
                  type="button"
                  disabled={isPending}
                  aria-label={`${value === null ? text.keep : text.remove}: ${label}`}
                  onClick={() => change(payment.id, value === null ? undefined : null)}
                  className="min-h-13 px-2 font-semibold text-[15px] text-danger"
                >
                  {value === null ? text.keep : text.remove}
                </button>
              </div>
            </Field>
          )
        })}
        {message && <FieldError>{message}</FieldError>}
        <Button type="submit" disabled={isPending}>
          {isPending ? text.saving : text.save}
        </Button>
        <Button variant="secondary" disabled={isPending} onClick={close}>
          {ptBR.orderActions.close}
        </Button>
      </form>
    </Sheet>
  )
}
