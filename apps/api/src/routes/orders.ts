import {
  closeOrderSchema,
  correctPaymentsSchema,
  createOrderSchema,
  listOrdersSchema,
  paymentSchema,
  updateOrderSchema,
} from '@studio-am/shared'
import { Hono } from 'hono'
import { createDb } from '../db/client'
import { changeOrder, createOrder, findOrder, listOrders } from '../db/orders'
import {
  cancel,
  complete,
  correctPayments,
  deliver,
  edit,
  OrderError,
  receivedCents,
  registerPayment,
  reopen,
} from '../domain/orders'
import { validate } from './validate'

// Chained on purpose: that is how Hono collects the types the front end uses through RPC (`hc`).
// The explicit 200 lets the client tell a successful response from an error one.
// Each action has its own route, so the status only changes through the domain rules.
export const orderRoutes = new Hono<{ Bindings: Env }>()
  .get('/', validate('query', listOrdersSchema), async (c) =>
    c.json(await listOrders(createDb(c.env.DB), c.req.valid('query')), 200),
  )
  .post('/', validate('json', createOrderSchema), async (c) => {
    const id = await createOrder(createDb(c.env.DB), c.req.valid('json'), 'app')
    return c.json({ id }, 201)
  })
  .get('/:id', async (c) => {
    const order = await findOrder(createDb(c.env.DB), c.req.param('id'))
    if (!order) throw new OrderError('order_not_found')
    // The original message is kept for audit only, and the sale is a cash-book detail.
    const { rawMessage: _rawMessage, sale: _sale, customerId: _customerId, ...rest } = order
    return c.json({ ...rest, receivedCents: receivedCents(order.payments) }, 200)
  })
  .patch('/:id', validate('json', updateOrderSchema), async (c) => {
    const details = c.req.valid('json')
    await changeOrder(createDb(c.env.DB), c.req.param('id'), 'app', (o) => edit(o, details))
    return c.body(null, 204)
  })
  .post('/:id/payments', validate('json', paymentSchema), async (c) => {
    const payment = c.req.valid('json')
    await changeOrder(createDb(c.env.DB), c.req.param('id'), 'app', (o) =>
      registerPayment(o, payment),
    )
    return c.body(null, 204)
  })
  .patch('/:id/payments', validate('json', correctPaymentsSchema), async (c) => {
    const { payments } = c.req.valid('json')
    await changeOrder(createDb(c.env.DB), c.req.param('id'), 'app', (o) =>
      correctPayments(o, payments),
    )
    return c.body(null, 204)
  })
  .post('/:id/deliver', validate('json', closeOrderSchema), async (c) => {
    const { payment } = c.req.valid('json')
    await changeOrder(createDb(c.env.DB), c.req.param('id'), 'app', (o) =>
      deliver(o, new Date(), payment ?? undefined),
    )
    return c.body(null, 204)
  })
  .post('/:id/complete', validate('json', closeOrderSchema), async (c) => {
    const { payment } = c.req.valid('json')
    await changeOrder(createDb(c.env.DB), c.req.param('id'), 'app', (o) =>
      complete(o, new Date(), payment ?? undefined),
    )
    return c.body(null, 204)
  })
  .post('/:id/cancel', async (c) => {
    await changeOrder(createDb(c.env.DB), c.req.param('id'), 'app', (o) => cancel(o, new Date()))
    return c.body(null, 204)
  })
  .post('/:id/reopen', async (c) => {
    await changeOrder(createDb(c.env.DB), c.req.param('id'), 'app', reopen)
    return c.body(null, 204)
  })
