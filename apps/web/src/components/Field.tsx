import type { ReactNode } from 'react'
import { FieldError } from './FieldError'

interface FieldProps {
  /** The id of the input inside. The error gets `<id>-error`, for its aria-describedby. */
  id: string
  label: string
  error?: string | false
  children: ReactNode
}

export function Field({ id, label, error, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-semibold text-[15px]">
        {label}
      </label>
      {children}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  )
}
