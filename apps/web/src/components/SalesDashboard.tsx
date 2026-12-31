import { formatCents } from '@studio-am/shared'
import { CatchBoundary } from '@tanstack/react-router'
import { lazy, Suspense } from 'react'
import { useSales } from '../hooks/useSales'
import { useToday } from '../hooks/useToday'
import { ptBR } from '../i18n/pt-BR'
import { salesOfYear, salesYears, totalOf } from '../lib/sales'
import { LoadError } from './LoadError'
import { Screen } from './Screen'
import { StatCard } from './StatCard'
import { YearPicker } from './YearPicker'

// Recharts is big: it arrives after the totals are on the screen, and only here.
const SalesCharts = lazy(() =>
  import('./SalesCharts').then((module) => ({ default: module.SalesCharts })),
)

export function SalesDashboard({ year: chosenYear }: { year: number | undefined }) {
  const today = useToday()
  const { data, isPending } = useSales()
  const text = ptBR.home

  if (!data) {
    return (
      <Screen title={text.title}>
        {isPending ? <p className="text-muted-foreground">{ptBR.loading}</p> : <LoadError />}
      </Screen>
    )
  }

  const years = salesYears(data.months, today)
  const currentYear = Number(today.slice(0, 4))
  const year = chosenYear && years.includes(chosenYear) ? chosenYear : currentYear
  const months = salesOfYear(data.months, year, today)
  const total = totalOf(months)

  return (
    <Screen title={text.title}>
      <YearPicker years={years} selected={year} />
      <dl className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
        <StatCard
          label={text.revenueIn(year)}
          value={formatCents(total.amountCents)}
          className="col-span-2 md:col-span-1"
        />
        <StatCard label={text.salesIn(year)} value={total.sales} />
        <StatCard label={text.customers} value={data.customers} />
      </dl>
      {months.length === 0 ? (
        <p className="py-6 text-center">{text.empty(year)}</p>
      ) : (
        // If the charts fail to download, the totals stay on the screen.
        <CatchBoundary getResetKey={() => year} errorComponent={LoadError}>
          {/* The same height as the charts, so nothing jumps when they arrive. */}
          <Suspense fallback={<div className="min-h-120" />}>
            {/* A new key starts over: the selected month belongs to one year. */}
            <SalesCharts key={year} months={months} />
          </Suspense>
        </CatchBoundary>
      )}
    </Screen>
  )
}
