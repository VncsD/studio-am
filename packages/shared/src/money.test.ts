import { describe, expect, it } from 'vitest'
import { formatCents, parseCents } from './money'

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

describe('parseCents', () => {
  it.each([
    ['90', 9000],
    ['90,5', 9050],
    ['R$ 1.234,56', 123456],
  ])('reads "%s" as %i cents', (input, expected) => {
    expect(parseCents(input)).toBe(expected)
  })

  it.each(['', '90.50', '0.500', '90,505', '-90'])('refuses "%s"', (input) => {
    expect(parseCents(input)).toBeUndefined()
  })
})
