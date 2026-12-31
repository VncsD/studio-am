const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** Formats integer cents as BRL. Use it only at the edges (UI and bot messages). */
export function formatCents(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`Expected integer cents, got ${cents}`)
  }
  return brl.format(cents / 100)
}

const wholeReais = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
})

/** "R$ 1.440": rounded, for charts, where the cents do not fit. The exact amount must be nearby. */
export const formatReais = (cents: number): string => wholeReais.format(cents / 100)

/**
 * Reads an amount typed in pt-BR ("90", "90,50", "1.234,56", "R$ 90") as integer cents. Anything
 * unclear is undefined: "90.50" could be 90,50 or a slip in 9.050, and the app never guesses money.
 */
export function parseCents(text: string): number | undefined {
  const match = /^(?:R\$)?\s*([1-9]\d{0,2}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(text.trim())
  if (!match) return undefined
  const [, reais = '', decimals = ''] = match
  // Joining the digits avoids multiplying decimals, which is where floats go wrong.
  return Number(reais.replaceAll('.', '') + decimals.padEnd(2, '0'))
}
