import type { ReactNode } from 'react'
import { BackButton } from './BackButton'

interface ScreenProps {
  title: string
  subtitle?: string
  /** Shows a back button beside the title. */
  canGoBack?: boolean
  /** Extra content inside the header, below the title. */
  header?: ReactNode
  children: ReactNode
}

/** A screen's header with the icing edge, and its content scrolling below. */
export function Screen({ title, subtitle, canGoBack, header, children }: ScreenProps) {
  return (
    <>
      <header className="bg-primary px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-3.5 text-white">
        <div className="flex items-center gap-1">
          {canGoBack && <BackButton />}
          <h1 className="text-[26px] leading-tight">{title}</h1>
        </div>
        {subtitle && <p className="mt-1.5 text-[15px]">{subtitle}</p>}
        {header}
      </header>
      <div aria-hidden="true" className="icing shrink-0" />
      <main className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pt-3.5 pb-7">
        {children}
      </main>
    </>
  )
}
