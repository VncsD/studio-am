import type { ReactNode } from 'react'

/** The name of a chart, with the color it uses. */
export function ChartTitle({ color, children }: { color: string; children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 font-semibold text-[15px]">
      <span className={`size-3 rounded-[3px] ${color}`} />
      {children}
    </p>
  )
}
