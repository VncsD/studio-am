import type { ReactNode } from 'react'
import { ptBR } from '../i18n/pt-BR'
import { ScreenHeader } from './ScreenHeader'

interface SplitScreenProps {
  title: string
  subtitle?: string
  /** Extra content in the header of the list. */
  header?: ReactNode
  /** Where the list lives, for the back button of an open order. */
  path: '/orders' | '/receivables'
  /** Whether the URL has an order. */
  isOrderOpen: boolean
  list: ReactNode
  /** The open order. */
  children: ReactNode
}

/**
 * A list and the order opened from it: side by side from `lg` on, one at a time below that. Both are
 * always drawn and CSS picks what shows, so the list keeps its scroll position when she comes back.
 */
export function SplitScreen(props: SplitScreenProps) {
  const { title, subtitle, header, path, isOrderOpen, list, children } = props

  return (
    <>
      {/* `contents` removes the div from the layout: only what is inside it counts. */}
      <div className={isOrderOpen ? 'hidden lg:contents' : 'contents'}>
        <ScreenHeader title={title} subtitle={subtitle}>
          {header}
        </ScreenHeader>
      </div>
      {isOrderOpen && (
        <div className="contents lg:hidden">
          <ScreenHeader title={ptBR.order.title} backTo={path} />
        </div>
      )}
      <main className="flex min-h-0 flex-1">
        <section
          aria-label={title}
          className={`${isOrderOpen ? 'hidden lg:flex' : 'flex'} min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pt-3.5 pb-7 md:px-8 md:pt-4.5 lg:w-[clamp(340px,38%,460px)] lg:flex-none lg:pr-6`}
        >
          {list}
        </section>
        <section
          aria-label={ptBR.order.title}
          className={`${isOrderOpen ? 'block' : 'hidden lg:block'} min-w-0 flex-1 overflow-y-auto border-border px-5 pt-3.5 pb-7 md:px-8 md:pt-5.5 lg:border-l lg:px-10`}
        >
          <div className="flex max-w-160 flex-col gap-5">{children}</div>
        </section>
      </main>
    </>
  )
}
