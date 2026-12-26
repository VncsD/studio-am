import { ScreenHeader, type ScreenHeaderProps } from './ScreenHeader'

/** A screen with a single column of content, scrolling below the header. */
export function Screen({ children, ...header }: ScreenHeaderProps) {
  return (
    <>
      <ScreenHeader {...header} />
      <main className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pt-3.5 pb-7 md:px-8 md:pt-6">
        {children}
      </main>
    </>
  )
}
