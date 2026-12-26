import {
  amountCentsSchema,
  calendarDateSchema,
  customerNameSchema,
  PERIODS,
  parseCents,
  parsePhone,
  requiredText,
} from '@studio-am/shared'
import { z } from 'zod'
import type { Customer } from './api'

/** What the inputs hold (always text) and what comes out of them once valid. */
export const orderFormSchema = z.object({
  customerName: customerNameSchema,
  /** Missing when the field is not on the screen: the customer has a phone. Shown, it is required. */
  phone: z
    .string()
    .optional()
    .transform((text, context) => {
      if (text === undefined) return undefined
      return parsePhone(text) ?? invalid(context)
    }),
  description: requiredText(500),
  dueDate: calendarDateSchema,
  duePeriod: z.enum(PERIODS),
  /** `null` means "nothing paid yet". An empty text means she said yes and still owes the amount. */
  deposit: z
    .string()
    .nullable()
    .transform((text, context) => {
      if (text === null) return undefined
      const cents = amountCentsSchema.safeParse(parseCents(text))
      return cents.success ? cents.data : invalid(context)
    }),
})

export type OrderFormInput = z.input<typeof orderFormSchema>
export type OrderFormOutput = z.output<typeof orderFormSchema>

function invalid(context: z.RefinementCtx): never {
  context.addIssue({ code: 'custom' })
  return z.NEVER
}

const sameCase = (name: string) =>
  name.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR')

const withoutAccents = (name: string) => sameCase(name).normalize('NFD').replace(/\p{M}/gu, '')

/** Names are unique ignoring case, so an equal name is the same customer. */
export const findCustomer = (customers: Customer[], name: string): Customer | undefined =>
  customers.find((customer) => sameCase(customer.name) === sameCase(name))

/** Customers to suggest while she types, forgiving missing accents. */
export function suggestCustomers(customers: Customer[], name: string): Customer[] {
  const typed = withoutAccents(name)
  if (!typed) return []
  const matches = customers.filter(({ name }) => withoutAccents(name).includes(typed))
  // Nothing left to choose: the only match is what she typed.
  if (matches.length === 1 && findCustomer(matches, name)) return []
  // "Ana" before "Mariana".
  const startsWith = (customer: Customer) => withoutAccents(customer.name).startsWith(typed)
  return [...matches.filter(startsWith), ...matches.filter((customer) => !startsWith(customer))]
}
