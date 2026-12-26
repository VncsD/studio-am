import { zodResolver } from '@hookform/resolvers/zod'
import { formatPhone } from '@studio-am/shared'
import { useId } from 'react'
import { useForm } from 'react-hook-form'
import { useUpdateCustomer } from '../hooks/useUpdateCustomer'
import { ptBR } from '../i18n/pt-BR'
import { type Customer, errorMessage } from '../lib/api'
import { customerFormSchema } from '../lib/customerForm'
import { Button } from './Button'
import { Field } from './Field'
import { FieldError } from './FieldError'

const text = ptBR.customers

export function CustomerForm({ customer, onDone }: { customer: Customer; onDone: () => void }) {
  const id = useId()
  const { save, isPending, error } = useUpdateCustomer(customer.id)
  const savedPhone = customer.phone ? formatPhone(customer.phone) : ''
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(customerFormSchema(savedPhone)),
    defaultValues: { name: customer.name, phone: savedPhone },
  })

  const input = (name: 'name' | 'phone') => ({
    id: `${id}-${name}`,
    'aria-invalid': formState.errors[name] !== undefined,
    'aria-describedby': formState.errors[name] && `${id}-${name}-error`,
    autoComplete: 'off',
    ...register(name),
  })

  return (
    <form
      noValidate
      className="flex w-full max-w-160 flex-col gap-5 md:rounded-[20px] md:border md:border-border md:bg-surface md:p-8"
      onSubmit={handleSubmit(({ name, phone }) => {
        // Only what she changed, like when editing an order.
        const changes = { name: name === customer.name ? undefined : name, phone }
        if (!changes.name && !phone) return onDone()
        save(changes, onDone)
      })}
    >
      <Field id={`${id}-name`} label={text.name} error={formState.errors.name && text.errors.name}>
        <input {...input('name')} autoCapitalize="words" className="field" />
      </Field>
      <Field
        id={`${id}-phone`}
        label={text.phone}
        error={formState.errors.phone && text.errors.phone}
      >
        <input
          {...input('phone')}
          type="tel"
          placeholder={ptBR.orderForm.phonePlaceholder}
          className="field tabular-nums"
        />
      </Field>
      <p className="text-[15px] text-muted-foreground">{text.everyOrder}</p>
      {error && <FieldError>{errorMessage(error)}</FieldError>}
      <Button type="submit" disabled={isPending}>
        {isPending ? text.saving : text.save}
      </Button>
    </form>
  )
}
