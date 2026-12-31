import { formatReais } from '@studio-am/shared'
import { type MouseEvent, useState } from 'react'
import {
  Bar,
  ComposedChart,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import { useIsDesktop } from '../hooks/useIsDesktop'
import { ptBR } from '../i18n/pt-BR'
import { monthName } from '../lib/dates'
import type { MonthSales } from '../lib/sales'
import { ChartTitle } from './ChartTitle'
import { MonthDetails } from './MonthDetails'
import { MonthValue } from './MonthValue'
import { SalesTable } from './SalesTable'

/** Up to this many months, every value fits on a phone. */
const FEW_MONTHS = 5

/**
 * Two charts, one above the other: how many sales, and how much they add up to. Both have the same
 * width, margins and months, so each point sits right above its bar. Tapping a month in either one
 * selects it in both.
 */
export function SalesCharts({ months }: { months: MonthSales[] }) {
  const isDesktop = useIsDesktop()
  const [chosen, setChosen] = useState<string>()
  // Without a choice, the latest month. A chosen one may be gone after a correction.
  const selected = months.find(({ month }) => month === chosen) ?? months.at(-1)
  if (!selected) return null

  const text = ptBR.home
  const hasRoom = isDesktop || months.length <= FEW_MONTHS
  const selectedIndex = months.indexOf(selected)

  /** Which values are written: all of them, or only the highest and the selected one. */
  const isWritten = (index: number, key: 'sales' | 'amountCents') => {
    if (hasRoom || index === selectedIndex) return true
    const highest = Math.max(...months.map((month) => month[key]))
    // Too close to the selected month, the two texts would overlap.
    return (
      index === months.findIndex((month) => month[key] === highest) &&
      Math.abs(index - selectedIndex) > 2
    )
  }

  // The months split the width equally, so the position of the tap tells which one it was. The click
  // of Recharts ignores taps outside the bars area, such as on the name of the month.
  const chooseMonth = ({ clientX, currentTarget }: MouseEvent) => {
    const { left, width } = currentTarget.getBoundingClientRect()
    const month = months[Math.floor(((clientX - left) / width) * months.length)]
    if (month) setChosen(month.month)
  }

  const chart = {
    data: months,
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    // The table below says the same to screen readers.
    accessibilityLayer: false,
  }
  // "band" gives each month a column, in the line chart too. By default the line would start and end
  // at the edges, away from its bars.
  const xAxis = { dataKey: 'month', scale: 'band' } as const
  const highlight = months.length > 1 && (
    <ReferenceArea
      x1={selected.month}
      x2={selected.month}
      fill="var(--color-primary-soft)"
      fillOpacity={1}
      radius={6}
    />
  )

  return (
    <section
      aria-label={text.charts}
      className="rounded-2xl border border-border bg-surface p-4 md:p-6"
    >
      {/* Overflow: the values of the first and last months are wider than their columns. */}
      <div
        aria-hidden="true"
        onClick={chooseMonth}
        className="cursor-pointer text-[13px] [&_svg]:overflow-visible"
      >
        <ChartTitle color="bg-brand-lavender">{text.sales}</ChartTitle>
        <ResponsiveContainer width="100%" height={110}>
          <ComposedChart {...chart}>
            <XAxis {...xAxis} hide />
            {/* The room above the highest point is for its value. */}
            <YAxis hide domain={[0, (highest: number) => highest * 1.4]} />
            {highlight}
            <Line
              dataKey="sales"
              stroke="var(--color-brand-lavender)"
              strokeWidth={2}
              dot={{ r: 5, fill: 'var(--color-brand-lavender)', stroke: 'white', strokeWidth: 2 }}
              activeDot={false}
              isAnimationActive={false}
              label={({ x, y, index = 0 }) => (
                <MonthValue x={x} y={y}>
                  {isWritten(index, 'sales') && months[index]?.sales}
                </MonthValue>
              )}
            />
          </ComposedChart>
        </ResponsiveContainer>
        <hr className="my-4 border-border" />
        <ChartTitle color="bg-primary">{text.revenue}</ChartTitle>
        <ResponsiveContainer width="100%" height={230}>
          <ComposedChart {...chart}>
            <XAxis
              {...xAxis}
              interval={0}
              tickLine={false}
              axisLine={{ stroke: 'var(--color-border)' }}
              tick={{ fill: 'var(--color-muted-foreground)' }}
              tickFormatter={(month: string) => monthName(month).slice(0, hasRoom ? 3 : 1)}
            />
            <YAxis hide domain={[0, (highest: number) => highest * 1.17]} />
            {highlight}
            <Bar
              dataKey="amountCents"
              fill="var(--color-primary)"
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
              label={({ x, y, width, index = 0 }) => (
                <MonthValue x={Number(x) + Number(width) / 2} y={y}>
                  {isWritten(index, 'amountCents') && formatReais(months[index]?.amountCents ?? 0)}
                </MonthValue>
              )}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <MonthDetails month={selected} />
      <SalesTable months={months} />
    </section>
  )
}
