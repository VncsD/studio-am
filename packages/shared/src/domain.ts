// Allowed values shared by the database, the Zod schemas and the UI.
// The pt-BR names are in the glossary of docs/03-data-model.md.

export const PERIODS = ['morning', 'afternoon', 'evening'] as const
export const ORDER_STATUSES = ['open', 'delivered', 'completed', 'cancelled'] as const
export const PAYMENT_KINDS = ['deposit', 'partial', 'final'] as const
export const SOURCES = ['whatsapp', 'app'] as const

export const LEDGER_TYPES = ['income', 'expense'] as const
export const LEDGER_KINDS = ['regular', 'sale', 'reversal'] as const
export const LEDGER_SOURCES = [...SOURCES, 'system'] as const
export const INCOME_CATEGORIES = ['sale', 'other'] as const
export const EXPENSE_CATEGORIES = [
  'ingredients',
  'packaging',
  'gas_energy',
  'delivery',
  'equipment',
  'other',
  'personal',
] as const
export const LEDGER_CATEGORIES = ['sale', ...EXPENSE_CATEGORIES] as const satisfies readonly (
  | (typeof INCOME_CATEGORIES)[number]
  | (typeof EXPENSE_CATEGORIES)[number]
)[]

export const PENDING_ACTION_STATUSES = ['pending', 'confirmed', 'discarded', 'expired'] as const
