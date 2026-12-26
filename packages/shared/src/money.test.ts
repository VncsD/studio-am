import { describe, expect, it } from 'vitest'
import { formatCents } from './money'

// Intl puts a non-breaking space after "R$".
const text = (cents: number) => formatCents(cents).replace(/\u00a0/g, ' ')

describe('formatCents', () => {
  it.each([
    [0, 'R$ 0,00'],
    [5, 'R$ 0,05'],
    [18000, 'R$ 180,00'],
    [123456, 'R$ 1.234,56'],
    [-18000, '-R$ 180,00'],
  ])('formats %i cents', (cents, expected) => {
    expect(text(cents)).toBe(expected)
  })

  it.each([90.5, Number.NaN, Number.POSITIVE_INFINITY])('rejects %s', (value) => {
    expect(() => formatCents(value)).toThrow(RangeError)
  })
})
