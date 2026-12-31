import type { ReactNode } from 'react'

interface MonthValueProps {
  x: number | string | undefined
  y: number | string | undefined
  children: ReactNode
}

/** A value written above its point or bar. The white outline keeps it readable over the next bar. */
export function MonthValue({ x, y, children }: MonthValueProps) {
  return (
    <text
      x={x}
      y={Number(y) - 10}
      textAnchor="middle"
      stroke="white"
      strokeWidth={4}
      paintOrder="stroke"
      className="fill-foreground font-semibold tabular-nums"
    >
      {children}
    </text>
  )
}
