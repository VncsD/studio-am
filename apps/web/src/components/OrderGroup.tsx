import type { ReactNode } from 'react'

export function OrderGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-[17px] text-primary-strong">{title}</h2>
      {children}
    </section>
  )
}
