import type { ComponentProps } from 'react'
import { FieldError } from './FieldError'

interface ChoiceGroupProps {
  label: string
  error?: string | false
  /** Each one is a radio input: `value`, `checked`, `onChange`… */
  options: (ComponentProps<'input'> & { label: string })[]
}

/** Radio inputs that look like buttons: only one can be on. */
export function ChoiceGroup({ label, error, options }: ChoiceGroupProps) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold text-[15px]">{label}</legend>
      <div className="flex gap-2">
        {options.map(({ label, ...input }) => (
          <label
            key={label}
            className="grid min-h-13 flex-1 place-items-center rounded-[14px] border-[1.5px] border-border bg-surface font-semibold text-[15px] text-primary-strong has-checked:border-primary has-checked:bg-primary has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
          >
            <input type="radio" className="sr-only" {...input} />
            {label}
          </label>
        ))}
      </div>
      {error && (
        <div className="mt-2">
          <FieldError>{error}</FieldError>
        </div>
      )}
    </fieldset>
  )
}
