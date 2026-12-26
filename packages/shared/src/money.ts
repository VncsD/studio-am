const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** Formats integer cents as BRL. Use it only at the edges (UI and bot messages). */
export function formatCents(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`Expected integer cents, got ${cents}`)
  }
  return brl.format(cents / 100)
}
