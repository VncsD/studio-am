import { calendarDateSchema, type SpokenDate, WEEKDAYS } from '@studio-am/shared'

const DAY_MS = 24 * 60 * 60 * 1000

export const addDays = (date: string, days: number): string | undefined => {
  const result = new Date(Date.parse(date) + days * DAY_MS)
  return Number.isNaN(result.getTime()) ? undefined : result.toISOString().slice(0, 10)
}

const pad = (value: number, length = 2) => String(value).padStart(length, '0')

/**
 * Whether an order due on `date` is the one she means. Unlike a new order, it may be in the past:
 * "o de sábado", said on a Sunday, was yesterday.
 */
export function matchesDate(date: string, spoken: SpokenDate, today: string): boolean {
  if (spoken.kind === 'days_from_today') return date === resolveDate(spoken, today)
  if (spoken.kind === 'weekday') {
    return new Date(date).getUTCDay() === WEEKDAYS.indexOf(spoken.weekday)
  }
  const [year = 0, month, day] = date.split('-').map(Number)
  return (
    day === spoken.day &&
    (spoken.month === null || month === spoken.month) &&
    (spoken.year === null || year % 100 === spoken.year % 100)
  )
}

/**
 * The `YYYY-MM-DD` day she meant, given the day she said it. A date without a year, or without a
 * month, is the next one to come. Undefined when there is no such day, e.g. 31/02.
 */
export function resolveDate(spoken: SpokenDate, today: string): string | undefined {
  if (spoken.kind === 'days_from_today') return addDays(today, spoken.days)

  if (spoken.kind === 'weekday') {
    const distance = WEEKDAYS.indexOf(spoken.weekday) - new Date(today).getUTCDay()
    // "Sábado", said on a Saturday, is the next one: for the same day she says "hoje".
    return addDays(today, (distance <= 0 ? distance + 7 : distance) + 7 * spoken.extraWeeks)
  }

  const { day, month, year } = spoken
  const [thisYear = 0, thisMonth = 0] = today.split('-').map(Number)
  const toDate = (y: number, m: number) =>
    calendarDateSchema.safeParse(`${pad(y, 4)}-${pad(m)}-${pad(day)}`).data

  // "27" as a year is 2027.
  if (year !== null) return toDate(year < 100 ? 2000 + year : year, month ?? thisMonth)
  if (month !== null) {
    const date = toDate(thisYear, month)
    return date && date >= today ? date : toDate(thisYear + 1, month)
  }
  // Two months in a row may lack or have passed the day: "dia 30", said on January 31, is in March.
  for (let index = thisMonth - 1; index < thisMonth + 2; index++) {
    const date = toDate(thisYear + Math.floor(index / 12), (index % 12) + 1)
    if (date && date >= today) return date
  }
  return undefined
}
