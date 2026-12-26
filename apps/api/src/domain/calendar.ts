// The calendar the iPhone subscribes to (docs/02-architecture.md, "`.ics` feed and periods"), in the
// iCalendar format (RFC 5545). Pure: it receives the orders and returns the text.
import type { ORDER_STATUSES, PERIODS } from '@studio-am/shared'

export interface CalendarOrder {
  id: string
  customerName: string
  description: string
  /** YYYY-MM-DD */
  dueDate: string
  duePeriod: (typeof PERIODS)[number]
  status: (typeof ORDER_STATUSES)[number]
  /** ISO 8601, UTC. */
  updatedAt: string
}

/** She agrees on a period, never on a time. These hours only give the event a place in the day. */
const BLOCKS = {
  morning: ['080000', '120000'],
  afternoon: ['130000', '180000'],
  evening: ['180000', '210000'],
} as const satisfies Record<CalendarOrder['duePeriod'], readonly [string, string]>

const TIME_ZONE = 'America/Sao_Paulo'

/** Cancelled orders are left out, so they disappear from her calendar at its next update. */
export function toCalendar(orders: readonly CalendarOrder[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//studio_am//Orders//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Pedidos',
    `X-WR-TIMEZONE:${TIME_ZONE}`,
    // How often to look for changes. Only a suggestion: iOS decides.
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    // The format asks for the rules of every time zone used. Brazil has had no summer time since 2019.
    'BEGIN:VTIMEZONE',
    `TZID:${TIME_ZONE}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:-0300',
    'TZOFFSETTO:-0300',
    'TZNAME:-03',
    'END:STANDARD',
    'END:VTIMEZONE',
    ...orders.filter(({ status }) => status !== 'cancelled').flatMap(toEvent),
    'END:VCALENDAR',
  ]
  return lines.map((line) => `${fold(line)}\r\n`).join('')
}

function toEvent(order: CalendarOrder): string[] {
  const day = order.dueDate.replaceAll('-', '')
  const [start, end] = BLOCKS[order.duePeriod]
  const summary = escapeText(`🎂 ${order.customerName} · ${order.description}`)
  return [
    'BEGIN:VEVENT',
    // The same id every time, so a changed order updates its event instead of adding another.
    `UID:${order.id}@studio-am`,
    `DTSTAMP:${order.updatedAt.replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;TZID=${TIME_ZONE}:${day}T${start}`,
    `DTEND;TZID=${TIME_ZONE}:${day}T${end}`,
    `SUMMARY:${summary}`,
    // Already delivered: nothing left to be reminded of.
    ...(order.status === 'open'
      ? [
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${summary}`,
          // 48 hours before the start.
          'TRIGGER:-PT48H',
          'END:VALARM',
        ]
      : []),
    'END:VEVENT',
  ]
}

/** These characters separate values in the format. A line break would start a new property. */
const escapeText = (text: string): string =>
  text.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n')

const encoder = new TextEncoder()

/** Lines have at most 75 bytes. A longer one continues on the next, which starts with a space. */
function fold(line: string): string {
  let folded = ''
  let bytes = 0
  // Character by character: cutting an "ã" or an emoji in half would corrupt it.
  for (const character of line) {
    const size = encoder.encode(character).length
    if (bytes + size > 75) {
      folded += '\r\n '
      bytes = 1
    }
    folded += character
    bytes += size
  }
  return folded
}
