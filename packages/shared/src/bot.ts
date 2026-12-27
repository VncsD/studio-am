import { z } from 'zod'
import { PERIODS } from './domain'

// What the LLM answers after reading one of her messages. It only copies what the message says: the
// code computes the date and the cents, and she confirms the result before anything is saved.

/** In the order of `Date.getUTCDay()`. */
export const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const

export const DATE_RANGES = [
  'this_week',
  'next_week',
  'weekend',
  'this_month',
  'next_month',
] as const

/** A day as she says it: "amanhã", "sábado", "dia 27", "05/01". */
export const spokenDateSchema = z.union([
  z.object({ kind: z.literal('days_from_today'), days: z.int() }),
  z.object({
    kind: z.literal('weekday'),
    weekday: z.enum(WEEKDAYS),
    /** 0 is the next one; 1 is the one a week after it. */
    extraWeeks: z.int(),
  }),
  z.object({
    kind: z.literal('calendar'),
    day: z.int(),
    month: z.int().nullable(),
    year: z.int().nullable(),
  }),
])

export const interpretedMessageSchema = z.object({
  intent: z.enum([
    'create_order',
    'complete_order',
    'register_payment',
    'cancel_order',
    'query_receivables',
    'query_agenda',
    'several_orders',
    'other',
  ]),
  customerName: z.string().nullable(),
  /** As written. Only used for a customer without a phone. */
  customerPhone: z.string().nullable(),
  description: z.string().nullable(),
  dueDate: spokenDateSchema.nullable(),
  duePeriod: z.enum(PERIODS).nullable(),
  /** Only for `query_agenda`, when she asks about more than one day. */
  range: z.enum(DATE_RANGES).nullable(),
  payment: z.union([
    z.object({ kind: z.literal('not_mentioned') }),
    z.object({ kind: z.literal('nothing_paid') }),
    /** The amount as she wrote it ("90", "1.250,50"), or null when she did not say how much. */
    z.object({ kind: z.literal('paid'), amount: z.string().nullable() }),
  ]),
})

export type DateRange = (typeof DATE_RANGES)[number]
export type SpokenDate = z.infer<typeof spokenDateSchema>
export type InterpretedMessage = z.infer<typeof interpretedMessageSchema>
