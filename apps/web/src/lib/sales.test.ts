import { expect, it } from 'vitest'
import { averageTicket, salesOfYear, salesYears } from './sales'

const history = [
  { month: '2026-11', sales: 2, amountCents: 30000 },
  { month: '2027-02', sales: 1, amountCents: 17000 },
]

it('fills the months without sales, from the first sale ever to the current month', () => {
  expect(salesOfYear(history, 2026, '2027-03-10')).toEqual([
    { month: '2026-11', sales: 2, amountCents: 30000 },
    { month: '2026-12', sales: 0, amountCents: 0 },
  ])
  expect(salesOfYear(history, 2027, '2027-03-10').map(({ sales }) => sales)).toEqual([0, 1, 0])
})

it('offers the current year even before its first sale', () => {
  expect(salesYears(history, '2028-01-01')).toEqual([2026, 2027, 2028])
  expect(salesOfYear(history, 2028, '2028-01-01')).toEqual([])
  expect(salesYears([], '2027-01-01')).toEqual([2027])
})

it('gives the average ticket in whole cents, and none without sales', () => {
  expect(averageTicket({ sales: 3, amountCents: 10000 })).toBe(3333)
  expect(averageTicket({ sales: 0, amountCents: 0 })).toBeUndefined()
})
