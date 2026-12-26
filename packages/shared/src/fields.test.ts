import { describe, expect, it } from 'vitest'
import {
  amountCentsSchema,
  calendarDateSchema,
  customerNameSchema,
  phoneSchema,
  requiredText,
} from './fields'

describe('amountCentsSchema', () => {
  it.each([1, 9000, 18000, 10_000_000])('accepts %i cents', (value) => {
    expect(amountCentsSchema.parse(value)).toBe(value)
  })

  it.each([0, -1, 10_000_001, 90.5, '9000', Number.NaN, Number.POSITIVE_INFINITY, null])(
    'rejects %j',
    (value) => {
      expect(amountCentsSchema.safeParse(value).success).toBe(false)
    },
  )
})

describe('calendarDateSchema', () => {
  it.each(['2026-12-26', '2026-12-31', '2027-01-01', '2026-02-28', '2028-02-29'])(
    'accepts %s',
    (value) => {
      expect(calendarDateSchema.parse(value)).toBe(value)
    },
  )

  it.each([
    '2026-02-29',
    '2026-02-30',
    '2026-04-31',
    '2026-13-01',
    '2026-12-00',
    '2026-1-5',
    '26/12/2026',
    '',
    // A timestamp is not a calendar date: its day differs between UTC and São Paulo.
    '2027-01-01T01:00:00Z',
    '2026-12-31T22:00:00-03:00',
  ])('rejects "%s"', (value) => {
    expect(calendarDateSchema.safeParse(value).success).toBe(false)
  })
})

describe('phoneSchema', () => {
  it.each(['+5548999998888', '+554833334444'])('accepts %s', (value) => {
    expect(phoneSchema.parse(value)).toBe(value)
  })

  it.each([
    '5548999998888',
    '48999998888',
    '+55 48 99999-8888',
    '+55(48)999998888',
    '+05548999998888',
    '+5548',
    '+5548999998888000',
    'https://wa.me/5548999998888',
    '',
  ])('rejects "%s"', (value) => {
    expect(phoneSchema.safeParse(value).success).toBe(false)
  })
})

describe('requiredText', () => {
  it('trims the text', () => {
    expect(requiredText(20).parse('  Bolo  ')).toBe('Bolo')
  })

  it.each(['', '   ', '\n\t'])('rejects blank text %j', (value) => {
    expect(requiredText(20).safeParse(value).success).toBe(false)
  })
})

describe('customerNameSchema', () => {
  it.each([
    ['Carla', 'Carla'],
    ['  Carla   Souza ', 'Carla Souza'],
    ['Jose\u0301', 'Jos\u00e9'],
  ])('turns "%s" into "%s"', (input, expected) => {
    expect(customerNameSchema.parse(input)).toBe(expected)
  })

  it.each(['', '   ', 'a'.repeat(101)])('rejects "%s"', (value) => {
    expect(customerNameSchema.safeParse(value).success).toBe(false)
  })
})
