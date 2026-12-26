// The `.ics` feed as docs/02-architecture.md and ADR 018, 025 and 059 describe it.
import { describe, expect, it } from 'vitest'
import { type CalendarOrder, toCalendar } from './calendar'

const order = (o: Partial<CalendarOrder> = {}): CalendarOrder => ({
  id: 'order-1',
  customerName: 'Carla Fictícia',
  description: 'Bolo',
  dueDate: '2027-01-15',
  duePeriod: 'morning',
  status: 'open',
  updatedAt: '2026-12-26T12:00:00.000Z',
  ...o,
})

// A small reader of the format (RFC 5545), so the tests do not depend on how the text is written.
const unfold = (ics: string) => ics.replace(/\r\n[ \t]/g, '').split('\r\n')

interface Component {
  lines: string[]
  alarms: string[][]
}

function events(ics: string): Component[] {
  const found: Component[] = []
  let event: Component | undefined
  let alarm: string[] | undefined
  for (const line of unfold(ics)) {
    if (line === 'BEGIN:VEVENT') event = { lines: [], alarms: [] }
    else if (line === 'END:VEVENT') {
      if (event) found.push(event)
      event = undefined
    } else if (line === 'BEGIN:VALARM') alarm = []
    else if (line === 'END:VALARM') {
      if (alarm) event?.alarms.push(alarm)
      alarm = undefined
    } else if (alarm) alarm.push(line)
    else event?.lines.push(line)
  }
  return found
}

const property = (lines: string[], name: string) => {
  const line = lines.find((l) => l.startsWith(`${name}:`) || l.startsWith(`${name};`))
  if (!line) throw new Error(`no ${name}`)
  const colon = line.indexOf(':')
  return { params: line.slice(name.length, colon), value: line.slice(colon + 1) }
}

/** The instant in UTC, whether the feed writes it in UTC or in São Paulo time (UTC-3, no DST). */
function instant(event: Component, name: 'DTSTART' | 'DTEND') {
  const { params, value } = property(event.lines, name)
  const iso = value.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z?$/, '$1-$2-$3T$4:$5:$6')
  if (value.endsWith('Z')) return new Date(`${iso}Z`).toISOString()
  expect(params).toContain('TZID=America/Sao_Paulo')
  return new Date(`${iso}-03:00`).toISOString()
}

const unescapeText = (value: string) =>
  value.replace(/\\(.)/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c))

const summary = (event: Component) => property(event.lines, 'SUMMARY').value

describe('toCalendar', () => {
  it('puts each order in the block of its period, in São Paulo time', () => {
    const feed = toCalendar([
      order({ id: 'a', duePeriod: 'morning' }),
      order({ id: 'b', duePeriod: 'afternoon' }),
      // 18:00–21:00 in São Paulo ends at midnight UTC, already in the next year.
      order({ id: 'c', duePeriod: 'evening', dueDate: '2026-12-31' }),
    ])

    expect(events(feed).map((e) => [instant(e, 'DTSTART'), instant(e, 'DTEND')])).toEqual([
      ['2027-01-15T11:00:00.000Z', '2027-01-15T15:00:00.000Z'],
      ['2027-01-15T16:00:00.000Z', '2027-01-15T21:00:00.000Z'],
      ['2026-12-31T21:00:00.000Z', '2027-01-01T00:00:00.000Z'],
    ])
  })

  it('drops cancelled orders and alerts 48 hours before only for open ones', () => {
    const statuses = ['open', 'delivered', 'completed', 'cancelled'] as const
    const feed = toCalendar(
      statuses.map((status) => order({ id: status, status, description: status })),
    )

    const alerts = events(feed).map((e) => [
      summary(e).split(' · ')[1],
      // The default anchor of a relative trigger is the start of the event.
      e.alarms.map((alarm) => {
        const { params, value } = property(alarm, 'TRIGGER')
        expect(params).not.toContain('RELATED=END')
        return value.replace(/^-P2D$/, '-PT48H')
      }),
    ])
    expect(alerts).toEqual([
      ['open', ['-PT48H']],
      ['delivered', []],
      ['completed', []],
    ])
  })

  it('titles the event with customer and order, escaping the characters of the format', () => {
    const description = 'Bolo, 100 docinhos; sabor A\\B e \\n literal'
    const [event] = events(toCalendar([order({ description })]))

    const raw = summary(event as Component)
    expect(unescapeText(raw)).toBe(`🎂 Carla Fictícia · ${description}`)
    // No comma or semicolon is left without its backslash.
    expect(raw.replace(/\\./g, '')).not.toMatch(/[,;]/)
  })

  it('does not let a line break in a text add lines to the feed', () => {
    const feed = toCalendar([
      order({
        customerName: 'Carla\rATTENDEE:mailto:x@example.com',
        description: 'Bolo\r\nEND:VEVENT\nLOCATION:injetado',
      }),
    ])

    expect(unfold(feed).join('\n')).not.toMatch(/^(ATTENDEE|LOCATION):/m)
    // A bare CR or LF would be read as a new line by some calendars.
    expect(feed.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
    expect(events(feed)).toHaveLength(1)
    expect(unescapeText(summary(events(feed)[0] as Component))).toBe(
      '🎂 Carla\nATTENDEE:mailto:x@example.com · Bolo\nEND:VEVENT\nLOCATION:injetado',
    )
  })

  it('folds long lines at 75 bytes without cutting accents or emoji', () => {
    const description = 'Pão de mel à moda 🍯🎂 ção '.repeat(20).trim()
    const feed = toCalendar([order({ description })])

    const bytes = new TextEncoder()
    for (const line of feed.split('\r\n')) {
      expect(bytes.encode(line).length).toBeLessThanOrEqual(75)
      // Half of an emoji does not survive the trip through UTF-8.
      expect(new TextDecoder().decode(bytes.encode(line))).toBe(line)
    }
    expect(unescapeText(summary(events(feed)[0] as Component))).toBe(
      `🎂 Carla Fictícia · ${description}`,
    )
  })
})
