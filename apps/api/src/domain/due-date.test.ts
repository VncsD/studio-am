// The LLM says which day she meant; the code computes the date (docs/04-bot.md, "LLM parsing").
import type { SpokenDate } from '@studio-am/shared'
import { expect, it } from 'vitest'
import { matchesDate, resolveDate, resolveRange } from './due-date'

const weekday = (weekday: 'saturday' | 'monday', extraWeeks = 0): SpokenDate => ({
  kind: 'weekday',
  weekday,
  extraWeeks,
})
const calendar = (day: number, month: number | null = null): SpokenDate => ({
  kind: 'calendar',
  day,
  month,
  year: null,
})

// 2026-12-26 is a Saturday.
it.each([
  ['"sábado" said on a Saturday is a week later', weekday('saturday'), '2027-01-02'],
  ['the one a week after the next', weekday('monday', 1), '2027-01-04'],
  ['a day of the month already gone is next month', calendar(5), '2027-01-05'],
  ['a day and month already gone is next year', calendar(10, 3), '2027-03-10'],
  ['a day that does not exist gives no date', calendar(31, 2), undefined],
])('%s', (_, spoken, expected) => {
  expect(resolveDate(spoken, '2026-12-26')).toBe(expected)
})

// January 31: the 30th of this month is gone and February has none.
it('takes the next month that has the day', () => {
  expect(resolveDate(calendar(30), '2027-01-31')).toBe('2027-03-30')
})

// Finding an order, the day may be gone: "o de sábado", said on a Sunday, was yesterday.
it('matches a past weekday to an order already due', () => {
  expect(matchesDate('2027-01-30', weekday('saturday'), '2027-01-31')).toBe(true)
  expect(matchesDate('2027-01-29', weekday('saturday'), '2027-01-31')).toBe(false)
})

it.each([
  // Wednesday
  ['this_week', '2027-01-27', '2027-01-27', '2027-01-31'],
  ['next_week', '2027-01-27', '2027-02-01', '2027-02-07'],
  ['weekend', '2027-01-27', '2027-01-30', '2027-01-31'],
  ['next_month', '2027-01-27', '2027-02-01', '2027-02-28'],
  ['this_month', '2027-12-30', '2027-12-30', '2027-12-31'],
  // Sunday
  ['this_week', '2027-01-31', '2027-01-31', '2027-02-07'],
  ['next_week', '2027-01-31', '2027-02-01', '2027-02-07'],
  ['weekend', '2027-01-31', '2027-01-31', '2027-01-31'],
] as const)('reads %s, said on %s, as %s to %s', (range, today, from, to) => {
  expect(resolveRange(range, today)).toEqual({ from, to })
})
