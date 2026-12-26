import { zValidator } from '@hono/zod-validator'
import type { ValidationTargets } from 'hono'
import type { ZodType } from 'zod'

/** Zod validation with the same error shape as the rest of the API: `{ error: code }`. */
export const validate = <T extends ZodType, Target extends keyof ValidationTargets>(
  target: Target,
  schema: T,
) =>
  zValidator(target, schema, (result, c) => {
    if (!result.success) {
      const issues = result.error.issues.map(({ path, message }) => ({ path, message }))
      return c.json({ error: 'invalid_input' as const, issues }, 400)
    }
  })
