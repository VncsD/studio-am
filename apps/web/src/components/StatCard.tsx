interface StatCardProps {
  label: string
  value: string | number
  className?: string
}

/** One number and what it means. Goes inside a `<dl>`. */
export function StatCard({ label, value, className = '' }: StatCardProps) {
  return (
    <div className={`rounded-2xl border border-border bg-surface p-4 ${className}`}>
      <dt className="text-[15px] text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold text-2xl tabular-nums">{value}</dd>
    </div>
  )
}
