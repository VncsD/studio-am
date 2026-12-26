import { zodResolver } from '@hookform/resolvers/zod'
import { formatPhone, PERIODS } from '@studio-am/shared'
import { useId } from 'react'
import { useForm } from 'react-hook-form'
import { useCustomers } from '../hooks/useCustomers'
import { ptBR } from '../i18n/pt-BR'
import { type Customer, errorMessage } from '../lib/api'
import {
  findCustomer,
  type OrderFormInput,
  type OrderFormOutput,
  orderFormSchema,
  suggestCustomers,
} from '../lib/orderForm'
import { Button } from './Button'
import { ChoiceGroup } from './ChoiceGroup'
import { Field } from './Field'
import { FieldError } from './FieldError'

const text = ptBR.orderForm

interface OrderFormProps {
  /** The order being edited. Without it, the form is for a new one and asks about the deposit. */
  order?: Pick<OrderFormOutput, 'description' | 'dueDate' | 'duePeriod'> & { customer: Customer }
  isPending: boolean
  error: Error | null
  /** Without saving. */
  onLeave: () => void
  /** `changed` has the fields that differ from the order being edited. */
  onSubmit: (
    values: OrderFormOutput,
    customer: { id: string } | NewCustomer,
    changed: Partial<Record<keyof OrderFormInput, boolean>>,
  ) => void
}

interface NewCustomer {
  name: string
  phone?: string
}

export function OrderForm({ order, isPending, error, onLeave, onSubmit }: OrderFormProps) {
  const id = useId()
  const customers = useCustomers().data ?? (order ? [order.customer] : [])
  // React Hook Form keeps the values in the inputs themselves, so typing does not redraw the whole
  // form. `watch` asks to redraw for the fields that change what is on the screen.
  const { register, handleSubmit, watch, setValue, formState } = useForm<
    OrderFormInput,
    unknown,
    OrderFormOutput
  >({
    resolver: zodResolver(orderFormSchema),
    defaultValues: {
      customerName: order?.customer.name ?? '',
      phone: '',
      description: order?.description ?? '',
      dueDate: order?.dueDate ?? '',
      duePeriod: order?.duePeriod,
      deposit: null,
    },
  })

  // Read here because formState only keeps track of what is used while drawing.
  const { dirtyFields } = formState
  const customerName = watch('customerName')
  const deposit = watch('deposit')
  const customer = findCustomer(customers, customerName)
  const suggestions = customer ? [] : suggestCustomers(customers, customerName)

  const field = (name: keyof OrderFormInput) => {
    const isInvalid = formState.errors[name] !== undefined
    return {
      error: isInvalid && text.errors[name],
      input: {
        id: `${id}-${name}`,
        'aria-invalid': isInvalid,
        'aria-describedby': isInvalid ? `${id}-${name}-error` : undefined,
        // The phone goes away with its field, or a bad number nobody sees would block saving.
        ...register(name, { shouldUnregister: name === 'phone' }),
      },
    }
  }
  const fields = {
    customerName: field('customerName'),
    phone: field('phone'),
    description: field('description'),
    dueDate: field('dueDate'),
    deposit: field('deposit'),
  }

  return (
    <form
      noValidate
      className="flex w-full flex-col gap-5 md:mx-auto md:grid md:max-w-200 md:grid-cols-2 md:gap-6 md:rounded-[20px] md:border md:border-border md:bg-surface md:p-8"
      onSubmit={handleSubmit((values) =>
        onSubmit(
          values,
          customer ? { id: customer.id } : { name: values.customerName, phone: values.phone },
          dirtyFields,
        ),
      )}
    >
      <Field
        id={fields.customerName.input.id}
        label={text.customer}
        error={fields.customerName.error}
      >
        <input
          {...fields.customerName.input}
          placeholder={text.customerPlaceholder}
          autoComplete="off"
          autoCapitalize="words"
          className="field"
        />
        {suggestions.length > 0 && (
          <ul aria-label={text.suggestions} className="flex flex-wrap gap-2">
            {suggestions.map(({ id, name }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => {
                    setValue('customerName', name, { shouldValidate: true, shouldDirty: true })
                  }}
                  className="min-h-11 rounded-full bg-primary-soft px-4 font-semibold text-[15px] text-primary-strong"
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
        )}
        {customer && (
          <p className="text-[15px] text-muted-foreground">
            {text.knownCustomer} ·{' '}
            <span className="whitespace-nowrap">
              {customer.phone ? formatPhone(customer.phone) : text.withoutPhone}
            </span>
          </p>
        )}
      </Field>
      {!customer && (
        <Field id={fields.phone.input.id} label={text.phone} error={fields.phone.error}>
          <input
            {...fields.phone.input}
            type="tel"
            placeholder={text.phonePlaceholder}
            autoComplete="off"
            className="field tabular-nums"
          />
        </Field>
      )}
      <Field
        id={fields.description.input.id}
        label={text.description}
        error={fields.description.error}
        className="md:col-span-2"
      >
        <textarea
          {...fields.description.input}
          rows={2}
          maxLength={500}
          placeholder={text.descriptionPlaceholder}
          className="field py-3"
        />
      </Field>
      <Field id={fields.dueDate.input.id} label={text.dueDate} error={fields.dueDate.error}>
        <input {...fields.dueDate.input} type="date" className="field appearance-none" />
      </Field>
      <ChoiceGroup
        label={text.duePeriod}
        error={formState.errors.duePeriod && text.errors.duePeriod}
        options={PERIODS.map((period) => ({
          label: text.periods[period],
          value: period,
          ...register('duePeriod'),
        }))}
      />
      {!order && (
        <ChoiceGroup
          label={text.hasDeposit}
          options={[
            {
              label: text.noDeposit,
              name: `${id}-has-deposit`,
              checked: deposit === null,
              onChange: () => setValue('deposit', null),
            },
            {
              label: text.yesDeposit,
              name: `${id}-has-deposit`,
              checked: deposit !== null,
              onChange: () => setValue('deposit', ''),
            },
          ]}
        />
      )}
      {deposit !== null && (
        <Field id={fields.deposit.input.id} label={text.deposit} error={fields.deposit.error}>
          <input
            {...fields.deposit.input}
            inputMode="decimal"
            autoComplete="off"
            placeholder={ptBR.orderActions.amountPlaceholder}
            className="field tabular-nums"
          />
        </Field>
      )}
      <div className="flex flex-col gap-4 md:col-span-2">
        {error && <FieldError>{errorMessage(error)}</FieldError>}
        <div className="flex flex-col md:flex-row md:justify-end md:gap-2.5">
          {/* A phone has the menu or the back button for this. */}
          <Button
            variant="secondary"
            className="hidden md:block"
            disabled={isPending}
            onClick={onLeave}
          >
            {text.leave}
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? text.saving : text.save}
          </Button>
        </div>
      </div>
    </form>
  )
}
