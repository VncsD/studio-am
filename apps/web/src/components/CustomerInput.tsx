import { Autocomplete } from '@base-ui/react/autocomplete'
import { formatPhone } from '@studio-am/shared'
import type { ComponentProps } from 'react'
import { ptBR } from '../i18n/pt-BR'
import type { Customer } from '../lib/api'
import { suggestCustomers } from '../lib/orderForm'

const text = ptBR.orderForm

interface CustomerInputProps
  extends Pick<
    ComponentProps<'input'>,
    'id' | 'name' | 'ref' | 'onBlur' | 'aria-invalid' | 'aria-describedby'
  > {
  customers: Customer[]
  value: string
  onChange: (name: string) => void
}

/**
 * The customer's name, with the ones already registered to choose from. Any other name stays as
 * typed. Base UI handles the list: position, arrow keys and what a screen reader says.
 */
export function CustomerInput({ customers, value, onChange, ...input }: CustomerInputProps) {
  return (
    <Autocomplete.Root
      // Already filtered, so that "Livia" finds "Lívia".
      items={suggestCustomers(customers, value)}
      mode="none"
      itemToStringValue={(customer) => customer.name}
      value={value}
      onValueChange={onChange}
    >
      <Autocomplete.Input
        {...input}
        placeholder={text.customerPlaceholder}
        autoCapitalize="words"
        className="field"
      />
      <Autocomplete.Portal>
        <Autocomplete.Positioner align="start" sideOffset={6} className="z-50">
          <Autocomplete.Popup className="w-(--anchor-width) overflow-hidden rounded-[14px] border border-border bg-surface shadow-lg data-empty:hidden">
            <Autocomplete.List
              aria-label={text.suggestions}
              className="max-h-[min(18rem,var(--available-height))] overflow-y-auto p-1.5"
            >
              {(customer: Customer) => (
                <Autocomplete.Item
                  key={customer.id}
                  value={customer}
                  className="flex min-h-12 cursor-pointer flex-wrap items-center justify-between gap-x-3 rounded-[10px] px-3 py-1.5 data-highlighted:bg-primary-soft"
                >
                  <span className="font-semibold">{customer.name}</span>
                  <span className="text-[15px] text-muted-foreground tabular-nums">
                    {customer.phone ? formatPhone(customer.phone) : text.withoutPhone}
                  </span>
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}
