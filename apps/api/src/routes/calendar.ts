import { Hono } from 'hono'
import { timingSafeEqual } from 'hono/utils/buffer'
import { createDb } from '../db/client'
import { listCalendarOrders } from '../db/orders'
import { toCalendar } from '../domain/calendar'

/** Shorter than this is a mistake: the token is the only thing protecting the calendar. */
const MIN_TOKEN_LENGTH = 32

/** The secret part of the address, or undefined when the calendar is off. */
const calendarToken = ({ ICS_TOKEN: token }: Env): string | undefined =>
  token && token.length >= MIN_TOKEN_LENGTH ? token : undefined

/**
 * What the iPhone reads. It cannot sign in, so this path stays outside the Cloudflare Access login
 * and whoever has the address can read it. That is why it has no phones and no amounts.
 */
export const calendarFeed = new Hono<{ Bindings: Env }>().get('/:file', async (c) => {
  const token = calendarToken(c.env)
  // The comparison takes the same time however many characters are right, so timing gives no hints.
  if (!token || !(await timingSafeEqual(c.req.param('file'), `${token}.ics`))) {
    return c.notFound()
  }

  return c.body(toCalendar(await listCalendarOrders(createDb(c.env.DB))), 200, {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex',
  })
})

/** For the Settings screen, behind the login. `path` is null when the calendar is off. */
export const calendarRoutes = new Hono<{ Bindings: Env }>().get('/', (c) => {
  const token = calendarToken(c.env)
  c.header('Cache-Control', 'no-store')
  return c.json({ path: token ? `/calendar/${token}.ics` : null }, 200)
})
