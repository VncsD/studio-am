import { formatCents } from '@studio-am/shared'
import { ptBR } from '../i18n/pt-BR'
import type { OrderDetails } from '../lib/api'
import { shortDay } from '../lib/dates'

type OrderPaymentsProps = Pick<OrderDetails, 'payments' | 'receivedCents'>

export function OrderPayments({ payments, receivedCents }: OrderPaymentsProps) {
  return (
    <section className="flex flex-col gap-2.5 rounded-2xl border border-border bg-surface p-4 tabular-nums">
      <h3 className="text-base text-primary-strong">{ptBR.order.payments}</h3>
      {payments.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">{ptBR.order.nothingReceived}</p>
      ) : (
        <>
          {payments.map((payment) => (
            <p key={payment.id} className="flex justify-between gap-3 text-[15px]">
              <span>
                {ptBR.paymentKind[payment.kind]} · {shortDay(payment.paidOn)}
              </span>
              <span>{formatCents(payment.amountCents)}</span>
            </p>
          ))}
          <p className="flex justify-between gap-3 font-semibold text-lg">
            <span>{ptBR.order.received}</span>
            <span>{formatCents(receivedCents)}</span>
          </p>
        </>
      )}
    </section>
  )
}
