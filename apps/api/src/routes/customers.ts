import { updateCustomerSchema } from '@studio-am/shared'
import { Hono } from 'hono'
import { createDb } from '../db/client'
import { listCustomers, updateCustomer } from '../db/customers'
import { validate } from './validate'

export const customerRoutes = new Hono<{ Bindings: Env }>()
  .get('/', async (c) => c.json(await listCustomers(createDb(c.env.DB)), 200))
  .patch('/:id', validate('json', updateCustomerSchema), async (c) => {
    await updateCustomer(createDb(c.env.DB), c.req.param('id'), c.req.valid('json'))
    return c.body(null, 204)
  })
