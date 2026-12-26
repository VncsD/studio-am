import { describe, expect, it } from 'vitest'
import {
  amountCentsSchema,
  calendarDateSchema,
  customerNameSchema,
  phoneSchema,
  requiredText,
} from './fields'

describe('amountCentsSchema', () => {
  it.each([1, 10_000_000])('accepts %i cents', (value) => {
    expect(amountCentsSchema.safeParse(value).success).toBe(true)
  })

  it.each([0, 10_000_001, 90.5, '9000'])('rejects %j', (value) => {
    expect(amountCentsSchema.safeParse(value).success).toBe(false)
  })
})

// A timestamp is not a calendar date: its day differs between UTC and São Paulo.
it.each(['2026-02-30', '2027-01-01T01:00:00Z'])('rejects the date %s', (value) => {
  expect(calendarDateSchema.safeParse(value).success).toBe(false)
})

describe('phoneSchema', () => {
  it('accepts E.164', () => {
    expect(phoneSchema.safeParse('+5548999998888').success).toBe(true)
  })

  it.each(['5548999998888', '+55 48 99999-8888', '+5548'])('rejects "%s"', (value) => {
    expect(phoneSchema.safeParse(value).success).toBe(false)
  })
})

it('refuses required text with only spaces', () => {
  expect(requiredText(20).safeParse('   ').success).toBe(false)
})

describe('customerNameSchema', () => {
  it.each([
    ['  Carla   Souza ', 'Carla Souza'],
    ['Jose\u0301', 'Jos\u00e9'],
  ])('turns "%s" into "%s"', (input, expected) => {
    expect(customerNameSchema.parse(input)).toBe(expected)
  })

  it('rejects only spaces', () => {
    expect(customerNameSchema.safeParse('   ').success).toBe(false)
  })
})
