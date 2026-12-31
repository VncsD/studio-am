import { Hono } from 'hono'
import { csrf } from 'hono/csrf'
import { HTTPException } from 'hono/http-exception'
import { requireAccess } from './access'
import { createDb } from './db/client'
import { listOrders } from './db/orders'
import { salesSummary } from './db/sales'
import { OrderError, type OrderErrorCode } from './domain/orders'
import { calendarFeed, calendarRoutes } from './routes/calendar'
import { customerRoutes } from './routes/customers'
import { orderRoutes } from './routes/orders'
import { telegramWebhook } from './routes/telegram'

const ERROR_STATUS = {
  order_not_found: 404,
  customer_not_found: 422,
  customer_phone_required: 422,
  payment_not_found: 422,
  nothing_received: 422,
  customer_name_taken: 409,
  customer_phone_taken: 409,
  invalid_status: 409,
  conflict: 409,
} as const satisfies Record<OrderErrorCode, number>

export const app = new Hono<{ Bindings: Env }>()
  // Cloudflare Access signs her in with a cookie, which the browser also sends when another site
  // submits a form here. This refuses those requests.
  .use('/api/*', csrf())
  .use('/api/*', requireAccess)
  .get('/api/health', (c) => c.json({ ok: true }))
  .route('/api/orders', orderRoutes)
  .route('/api/calendar', calendarRoutes)
  .route('/calendar', calendarFeed)
  .route('/webhook/telegram', telegramWebhook)
  .route('/api/customers', customerRoutes)
  // Collections: delivered and not fully paid. Only what was received, never a balance.
  .get('/api/receivables', async (c) =>
    c.json(await listOrders(createDb(c.env.DB), { status: 'delivered' }), 200),
  )
  .get('/api/sales', async (c) => c.json(await salesSummary(createDb(c.env.DB)), 200))

app.onError((error, c) => {
  if (error instanceof OrderError) return c.json({ error: error.code }, ERROR_STATUS[error.code])
  // Thrown by Hono itself: malformed JSON (400) and the CSRF check (403).
  if (error instanceof HTTPException) {
    return c.json({ error: error.status === 403 ? 'forbidden' : 'invalid_input' }, error.status)
  }
  // Cloudflare may store the address along with the message, and the calendar's address is a secret.
  if (!c.req.path.startsWith('/calendar/')) console.error(error)
  return c.json({ error: 'internal' }, 500)
})

/** For the typed RPC client in the front end. */
export type AppType = typeof app
