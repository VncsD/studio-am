import { formatCents } from '@studio-am/shared'
import { ptBR } from '../i18n/pt-BR'
import { monthName } from '../lib/dates'
import { averageTicket, type MonthSales } from '../lib/sales'

/** The exact numbers of the selected month. */
export function MonthDetails({ month }: { month: MonthSales }) {
  const text = ptBR.home
  const ticket = averageTicket(month)
  const details = [
    [text.month, monthName(month.month)],
    [text.revenue, formatCents(month.amountCents)],
    [text.sales, month.sales],
    [text.averageTicket, ticket === undefined ? text.noTicket : formatCents(ticket)],
  ] as const

  return (
    <dl
      aria-live="polite"
      className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-border border-t pt-4 md:grid-cols-4"
    >
      {details.map(([label, value]) => (
        <div key={label}>
          <dt className="text-muted-foreground text-sm">{label}</dt>
          <dd className="font-semibold text-lg tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
