import { formatCents } from '@studio-am/shared'
import { ptBR } from '../i18n/pt-BR'
import { monthName } from '../lib/dates'
import { averageTicket, type MonthSales } from '../lib/sales'

/** The numbers of the charts, for screen readers. */
export function SalesTable({ months }: { months: MonthSales[] }) {
  const text = ptBR.home

  return (
    // On the div: a table ignores the 1px width of `sr-only` and would widen the page.
    <div className="sr-only">
      <table>
        <caption>{text.charts}</caption>
        <thead>
          <tr>
            <th scope="col">{text.month}</th>
            <th scope="col">{text.revenue}</th>
            <th scope="col">{text.sales}</th>
            <th scope="col">{text.averageTicket}</th>
          </tr>
        </thead>
        <tbody>
          {months.map((month) => {
            const ticket = averageTicket(month)
            return (
              <tr key={month.month}>
                <th scope="row">{monthName(month.month)}</th>
                <td>{formatCents(month.amountCents)}</td>
                <td>{month.sales}</td>
                <td>{ticket === undefined ? text.noTicket : formatCents(ticket)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
