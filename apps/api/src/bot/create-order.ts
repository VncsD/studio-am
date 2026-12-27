// The conversation that creates an order (docs/04-bot.md, "Create an order"), as pure functions:
// from what is known so far, which question comes next; and what an answer changes.
import {
  amountCentsSchema,
  type CreateOrder,
  createOrderSchema,
  customerNameSchema,
  type InterpretedMessage,
  PERIODS,
  parseCents,
  parsePhone,
  requiredText,
} from '@studio-am/shared'
import { z } from 'zod'
import { resolveDate } from '../domain/due-date'
import { botMessages } from './messages'
import { fold, type Option } from './question'

const descriptionSchema = requiredText(500)

const draftSchema = z.object({
  /** The day she sent the message, in São Paulo: when a deposit was paid. */
  sentOn: z.iso.date(),
  rawMessage: z.string(),
  description: z.string().optional(),
  customerName: z.string().optional(),
  customerId: z.string().optional(),
  /** Nobody among the customers: a new one is created with the order. */
  isNewCustomer: z.boolean().optional(),
  phone: z.string().optional(),
  dueDate: z.string().optional(),
  duePeriod: z.enum(PERIODS).optional(),
  /** Missing until she says something about it: the bot never assumes. */
  payment: z
    .union([
      z.object({ kind: z.literal('nothing_paid') }),
      z.object({ kind: z.literal('paid'), amountCents: z.int().optional() }),
    ])
    .optional(),
})

const STEPS = [
  'description',
  'customerName',
  'customer',
  'otherName',
  'phone',
  'dueDate',
  'duePeriod',
  'hasPayment',
  'amount',
  'confirm',
  'edit',
] as const

/** What is kept in `pending_actions.payload` between two messages. */
export const createOrderStateSchema = z.object({
  draft: draftSchema,
  step: z.enum(STEPS),
  question: z.object({
    text: z.string(),
    options: z.array(z.object({ key: z.string(), mark: z.string().optional(), text: z.string() })),
  }),
})

export type OrderDraft = z.infer<typeof draftSchema>
export type CreateOrderState = z.infer<typeof createOrderStateSchema>

export interface Customer {
  id: string
  name: string
  phone: string | null
}

const texts = botMessages.createOrder
const cancelOption: Option = { key: 'cancel', mark: '❌', text: botMessages.cancel }

/** Same comparison as the unique index of the database: accents count, case does not. */
const sameName = (a: string, b: string) =>
  a.normalize('NFC').trim().toLowerCase() === b.normalize('NFC').trim().toLowerCase()

/** "carla" finds "Carla" and "Carla Souza". Accents do not count here: she types on a phone. */
const matchesName = (customer: Customer, name: string) =>
  `${fold(customer.name)} `.startsWith(`${fold(name)} `)

/** The next thing to ask: what is missing, or the summary to confirm. */
export function nextQuestion(known: OrderDraft, customers: Customer[]): CreateOrderState {
  const draft = { ...known }
  const ask = (
    step: CreateOrderState['step'],
    text: string,
    options: Option[] = [cancelOption],
  ): CreateOrderState => ({ draft, step, question: { text, options } })

  if (!draft.description) return ask('description', texts.askDescription)
  if (!draft.customerName) return ask('customerName', texts.askCustomerName)

  let customer = customers.find(({ id }) => id === draft.customerId)
  if (!customer && !draft.isNewCustomer) {
    const { customerName } = draft
    const matches = customers.filter((candidate) => matchesName(candidate, customerName))
    if (matches.length > 1) {
      return ask('customer', texts.whichCustomer(customerName), [
        ...matches.map(({ id, name, phone }, index) => ({
          key: id,
          mark: `${index + 1}.`,
          text: phone ? `${name} · final ${phone.slice(-4)}` : name,
        })),
        { key: 'other', mark: `${matches.length + 1}.`, text: texts.someoneElse },
      ])
    }
    customer = matches[0]
    draft.customerId = customer?.id
    draft.isNewCustomer = !customer
  }
  if (!customer) {
    const { customerName } = draft
    const taken = customers.find(({ name }) => sameName(name, customerName))
    if (taken) return ask('otherName', texts.nameTaken(taken.name))
  }

  // A saved phone is never replaced from an order (ADR 056).
  if (customer?.phone) draft.phone = undefined
  else {
    const name = customer?.name ?? draft.customerName
    if (!draft.phone) return ask('phone', texts.askPhone(name, !customer))
    const owner = customers.find(({ phone }) => phone === draft.phone)
    if (owner) {
      draft.phone = undefined
      return ask('phone', texts.phoneTaken(owner.name))
    }
  }

  if (!draft.dueDate) return ask('dueDate', texts.askDueDate)
  if (!draft.duePeriod) {
    return ask('duePeriod', texts.askDuePeriod, [
      ...PERIODS.map((key) => ({ key, text: botMessages.periods[key] })),
      cancelOption,
    ])
  }

  if (!draft.payment) {
    return ask('hasPayment', texts.askPayment, [
      { key: 'yes', mark: '✅', text: texts.paid },
      { key: 'no', mark: '❌', text: texts.notPaidYet },
    ])
  }
  if (draft.payment.kind === 'paid' && !draft.payment.amountCents) {
    return ask('amount', texts.askAmount)
  }

  const summary = texts.summary({
    description: draft.description,
    customerName: customer?.name ?? draft.customerName,
    newPhone: customer?.phone ? undefined : draft.phone,
    isNewCustomer: !customer,
    dueDate: draft.dueDate,
    duePeriod: draft.duePeriod,
    today: draft.sentOn,
    paidCents: draft.payment.kind === 'paid' ? draft.payment.amountCents : undefined,
  })
  return ask('confirm', summary, [
    { key: 'confirm', mark: '✅', text: texts.confirm },
    { key: 'edit', mark: '✏️', text: texts.edit },
    cancelOption,
  ])
}

export const editQuestion = (draft: OrderDraft): CreateOrderState => ({
  draft,
  step: 'edit',
  question: { text: texts.askEdit, options: [cancelOption] },
})

export type Answer =
  | { kind: 'draft'; draft: OrderDraft }
  | { kind: 'confirm' | 'edit' | 'cancel' }
  /** Free text only the LLM can read: a date, or what to change. */
  | { kind: 'interpret' }
  /** Not an answer to this question. `problem` says why, when there is something to say. */
  | { kind: 'invalid'; problem?: string }

/** She chose one of the options, by button or by typing it. */
export function chooseOption({ step, draft, question }: CreateOrderState, key: string): Answer {
  if (!question.options.some((option) => option.key === key)) return { kind: 'invalid' }
  if (key === 'confirm' || key === 'edit' || key === 'cancel') return { kind: key }

  if (step === 'customer') {
    const choice = key === 'other' ? { isNewCustomer: true } : { customerId: key }
    return { kind: 'draft', draft: { ...draft, ...choice } }
  }
  if (step === 'duePeriod') {
    return { kind: 'draft', draft: { ...draft, duePeriod: z.enum(PERIODS).parse(key) } }
  }
  if (step === 'hasPayment') {
    return {
      kind: 'draft',
      draft: { ...draft, payment: { kind: key === 'yes' ? 'paid' : 'nothing_paid' } },
    }
  }
  return { kind: 'invalid' }
}

/** She typed something that is not one of the options. */
export function readAnswer({ step, draft }: CreateOrderState, text: string): Answer {
  switch (step) {
    case 'description': {
      const description = descriptionSchema.safeParse(text).data
      if (!description) return { kind: 'invalid', problem: texts.invalidDescription }
      return { kind: 'draft', draft: { ...draft, description } }
    }
    case 'customerName':
    case 'otherName': {
      const customerName = customerNameSchema.safeParse(text).data
      if (!customerName) return { kind: 'invalid', problem: texts.invalidName }
      return { kind: 'draft', draft: { ...draft, customerName } }
    }
    case 'phone': {
      const phone = parsePhone(text)
      if (!phone) return { kind: 'invalid', problem: texts.invalidPhone }
      return { kind: 'draft', draft: { ...draft, phone } }
    }
    case 'amount': {
      const amountCents = readAmount(text)
      if (!amountCents) return { kind: 'invalid', problem: texts.invalidAmount }
      return { kind: 'draft', draft: { ...draft, payment: { kind: 'paid', amountCents } } }
    }
    case 'dueDate':
    case 'edit':
      return { kind: 'interpret' }
    default:
      return { kind: 'invalid' }
  }
}

const readAmount = (text: string): number | undefined =>
  amountCentsSchema.safeParse(parseCents(text)).data

/** Adds what the LLM understood to the draft. What the message does not mention stays as it was. */
export function applyMessage(
  draft: OrderDraft,
  message: InterpretedMessage,
  sentOn: string,
): OrderDraft {
  const description = descriptionSchema.safeParse(message.description).data
  const customerName = customerNameSchema.safeParse(message.customerName).data
  const dueDate = message.dueDate ? resolveDate(message.dueDate, sentOn) : undefined

  const changed: OrderDraft = {
    ...draft,
    description: description ?? draft.description,
    dueDate: dueDate ?? draft.dueDate,
    duePeriod: message.duePeriod ?? draft.duePeriod,
  }
  if (customerName && customerName !== draft.customerName) {
    // Someone else: who it is, and the phone, are to be found out again.
    changed.customerName = customerName
    changed.customerId = undefined
    changed.isNewCustomer = undefined
    changed.phone = undefined
  }
  changed.phone = parsePhone(message.customerPhone ?? '') ?? changed.phone
  const { payment } = message
  if (payment.kind === 'nothing_paid') changed.payment = { kind: 'nothing_paid' }
  if (payment.kind === 'paid') {
    // An amount that is not clear is asked for, never guessed.
    changed.payment = { kind: 'paid', amountCents: readAmount(payment.amount ?? '') }
  }
  return changed
}

/**
 * Reads the answer to "Para que dia é o pedido?": only the day, and the period if she said it.
 * Undefined when the message is about another order, which must not inherit anything from this one.
 */
export function applyDueDate(
  draft: OrderDraft,
  message: InterpretedMessage,
  sentOn: string,
): OrderDraft | undefined {
  const differs = (said: string | null, known = '') => !!said && fold(said) !== fold(known)
  if (
    message.intent === 'several_orders' ||
    differs(message.customerName, draft.customerName) ||
    differs(message.description, draft.description)
  ) {
    return undefined
  }
  const dueDate = message.dueDate ? resolveDate(message.dueDate, sentOn) : undefined
  return { ...draft, dueDate, duePeriod: message.duePeriod ?? draft.duePeriod }
}

/** What to save when she confirms. */
export function toOrder(draft: OrderDraft): CreateOrder {
  const { customerId, customerName, phone, description, dueDate, duePeriod, payment } = draft
  return createOrderSchema.parse({
    customer: customerId ? { id: customerId, phone } : { name: customerName, phone },
    description,
    dueDate,
    duePeriod,
    deposit:
      payment?.kind === 'paid'
        ? { amountCents: payment.amountCents, paidOn: draft.sentOn }
        : undefined,
  })
}
