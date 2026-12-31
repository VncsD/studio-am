import { addDays, format, parseISO } from 'date-fns'
import { ptBR as locale } from 'date-fns/locale'
import { ptBR } from '../i18n/pt-BR'

// Days travel as YYYY-MM-DD strings. parseISO reads them as midnight on this device, so formatting
// never shifts the day (new Date('2026-12-26') would be UTC, which is still the 25th in Brazil).

export const plusDays = (day: string, amount: number): string =>
  format(addDays(parseISO(day), amount), 'yyyy-MM-dd')

/** "sáb". Cut by hand: date-fns has no three-letter form in pt-BR (it gives "sab" or "sábado"). */
export const shortWeekday = (day: string): string =>
  format(parseISO(day), 'EEEE', { locale }).slice(0, 3)

/** "26" */
export const dayOfMonth = (day: string): string => format(parseISO(day), 'd')

/** "sáb, 26/12" */
export const shortDay = (day: string): string =>
  `${shortWeekday(day)}, ${format(parseISO(day), 'dd/MM')}`

/** "sábado, 26 de dezembro" */
export const longDay = (day: string): string =>
  format(parseISO(day), "EEEE, d 'de' MMMM", { locale })

/** "Dezembro", from a month such as 2026-12. */
export function monthName(month: string): string {
  const name = format(parseISO(`${month}-01`), 'LLLL', { locale })
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** "Hoje", "Amanhã" or "Segunda-feira, 28 de dezembro" */
export function dayTitle(day: string, today: string): string {
  if (day === today) return ptBR.dates.today
  if (day === plusDays(today, 1)) return ptBR.dates.tomorrow
  const text = longDay(day)
  return text.charAt(0).toUpperCase() + text.slice(1)
}
