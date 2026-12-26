import type { ReactNode } from 'react'
import { BackButton } from './BackButton'

export interface ScreenHeaderProps {
  title: string
  subtitle?: string
  /** Shows a back button beside the title. Opened from a link, it goes to this path. */
  backTo?: '/' | '/orders' | '/receivables'
  /** Extra content: below the title on a phone, beside it on wider screens. */
  children?: ReactNode
}

/** The band on top of every screen, with the icing edge. */
export function ScreenHeader({ title, subtitle, backTo, children }: ScreenHeaderProps) {
  return (
    <>
      <header className="flex flex-col justify-center gap-3.5 bg-primary px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-3.5 text-white md:min-h-22 md:flex-row md:items-center md:justify-between md:px-8 md:pt-[max(1rem,env(safe-area-inset-top))] md:pb-2.5">
        <div>
          <div className="flex items-center gap-1">
            {backTo && <BackButton fallback={backTo} />}
            <h1 className="text-[26px] leading-tight">{title}</h1>
          </div>
          {subtitle && <p className="mt-1.5 text-[15px] md:mt-1">{subtitle}</p>}
        </div>
        {children}
      </header>
      <div aria-hidden="true" className="icing shrink-0" />
    </>
  )
}
