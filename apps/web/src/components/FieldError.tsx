import type { ComponentProps } from 'react'

export function FieldError(props: ComponentProps<'p'>) {
  return <p role="alert" className="font-semibold text-[15px] text-danger" {...props} />
}
