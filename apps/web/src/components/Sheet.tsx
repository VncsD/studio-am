import { type ReactNode, useEffect, useId, useRef } from 'react'

interface SheetProps {
  title: string
  onClose: () => void
  children: ReactNode
}

/**
 * A panel over the bottom of the screen on a phone, a window in the middle of it on wider ones. It is a native <dialog>: the browser keeps the focus
 * inside, blocks the rest of the page and closes on Escape. Render it only while it is open.
 */
export function Sheet({ title, onClose, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()

  // showModal() only exists on the real DOM element, which React has created by the time the effect
  // runs. There is no prop for it: the `open` attribute would show the dialog without blocking.
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    // Otherwise the browser focuses the first field or button: on the iPhone the keyboard would
    // cover the sheet before she reads it.
    titleRef.current?.focus()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Escape. The parent decides: it may keep the sheet open while a request is running.
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      className="mx-auto mt-auto mb-0 max-h-[90dvh] w-full max-w-lg flex-col gap-4 rounded-t-3xl md:mb-auto md:max-w-115 md:rounded-3xl md:pb-6 bg-background px-5 pt-6 pb-[max(2rem,env(safe-area-inset-bottom))] text-foreground backdrop:bg-foreground/55 open:flex"
    >
      <h2 id={titleId} ref={titleRef} tabIndex={-1} className="text-[21px] outline-none">
        {title}
      </h2>
      {children}
    </dialog>
  )
}
