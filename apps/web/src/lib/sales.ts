import type { SalesSummary } from './api'

export type MonthSales = SalesSummary['months'][number]

const monthNumber = (month: string) => Number(month.slice(5, 7))

/** Every year she can look at: from the first sale to the current year. */
export function salesYears(months: MonthSales[], today: string): number[] {
  const current = Number(today.slice(0, 4))
  const first = Math.min(current, ...months.map(({ month }) => Number(month.slice(0, 4))))
  return Array.from({ length: current - first + 1 }, (_, index) => first + index)
}

/**
 * The months of a year, with zeros where nothing was sold. It starts at the first sale ever and stops
 * at the current month, so the line does not drop to zero in months outside her history. A year
 * without sales is an empty list.
 */
export function salesOfYear(months: MonthSales[], year: number, today: string): MonthSales[] {
  const ofYear = months.filter(({ month }) => month.startsWith(`${year}-`))
  if (ofYear.length === 0) return []
  // The API sends the months in order.
  const isFirstYear = ofYear[0] === months[0]
  const from = isFirstYear && ofYear[0] ? monthNumber(ofYear[0].month) : 1
  const to = today.startsWith(`${year}-`) ? monthNumber(today) : 12
  return Array.from({ length: to - from + 1 }, (_, index) => {
    const month = `${year}-${String(from + index).padStart(2, '0')}`
    return ofYear.find((sales) => sales.month === month) ?? { month, sales: 0, amountCents: 0 }
  })
}

export const totalOf = (months: MonthSales[]) =>
  months.reduce(
    (total, { sales, amountCents }) => ({
      sales: total.sales + sales,
      amountCents: total.amountCents + amountCents,
    }),
    { sales: 0, amountCents: 0 },
  )

/** Average ticket in whole cents. Undefined without sales: there is nothing to divide by. */
export const averageTicket = ({ sales, amountCents }: Omit<MonthSales, 'month'>) =>
  sales > 0 ? Math.round(amountCents / sales) : undefined
