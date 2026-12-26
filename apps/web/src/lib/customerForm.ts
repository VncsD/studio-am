import { customerNameSchema, parsePhone } from '@studio-am/shared'
import { z } from 'zod'

/**
 * `savedPhone` is the phone as first shown in the field. Left as it was, it comes out undefined: a
 * customer saved without one can still be renamed.
 */
export const customerFormSchema = (savedPhone: string) =>
  z.object({
    name: customerNameSchema,
    phone: z.string().transform((text, context) => {
      if (text === savedPhone) return undefined
      const phone = parsePhone(text)
      if (!phone) context.addIssue({ code: 'custom' })
      return phone
    }),
  })
