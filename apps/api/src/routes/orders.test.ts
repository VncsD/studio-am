// The HTTP layer only: input, output and error codes. The order rules are tested in domain/ and db/.
import { env } from 'cloudflare:workers'
import { ulid } from 'ulid'
import { expect, it } from 'vitest'
import { app } from '../app'

const send = (method: string, path: string, body?: unknown) =>
  app.request(
    path,
    {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  )

const get = async <T>(path: string) => (await app.request(path, {}, env)).json<T>()

let lastPhone = 900000500
const newPhone = () => `+5500${++lastPhone}`

async function newOrder(o: object = {}) {
  const response = await send('POST', '/api/orders', {
    customer: { name: `Cliente Fictício ${crypto.randomUUID()}`, phone: newPhone() },
    description: 'Bolo fictício',
    dueDate: '2026-12-15',
    duePeriod: 'morning',
    ...o,
  })
  expect(response.status).toBe(201)
  return (await response.json<{ id: string }>()).id
}

const payment = { amountCents: 9000, paidOn: '2026-12-15' }

it('takes an order from creation to completed, through the collections list', async () => {
  const customer = { name: 'Carla Fictícia', phone: newPhone() }
  const id = await newOrder({ customer, deposit: payment })
  const ids = async () => (await get<{ id: string }[]>('/api/receivables')).map((o) => o.id)

  expect(await ids()).not.toContain(id)
  expect((await send('POST', `/api/orders/${id}/deliver`, { payment: null })).status).toBe(204)
  expect(await ids()).toContain(id)
  expect((await send('POST', `/api/orders/${id}/complete`, { payment })).status).toBe(204)
  expect(await ids()).not.toContain(id)

  const order = await get(`/api/orders/${id}`)
  expect(order).toMatchObject({
    status: 'completed',
    customer,
    receivedCents: 18000,
    payments: [{ kind: 'deposit' }, { kind: 'final' }],
  })
  expect(order).not.toHaveProperty('rawMessage')
})

it('lists a date range by day and period, including orders with nothing paid', async () => {
  const evening = await newOrder({ dueDate: '2030-01-02', duePeriod: 'evening' })
  const afternoon = await newOrder({ dueDate: '2030-01-02', duePeriod: 'afternoon' })
  const morning = await newOrder({ dueDate: '2030-01-02', deposit: payment })
  await newOrder({ dueDate: '2030-01-03' })

  const list = await get<{ id: string; receivedCents: number }[]>(
    '/api/orders?from=2030-01-01&to=2030-01-02&status=open',
  )
  expect(list.map((o) => [o.id, o.receivedCents])).toEqual([
    [morning, 9000],
    [afternoon, 0],
    [evening, 0],
  ])
})

it.each([
  ['invalid input', 'POST', '/api/orders', { description: 'Bolo' }, 400, 'invalid_input'],
  ['a missing order', 'POST', '/api/orders/nope/cancel', undefined, 404, 'order_not_found'],
])('answers %s with a code', async (_, method, path, body, status, error) => {
  const response = await send(method, path, body)
  expect(response.status).toBe(status)
  expect(await response.json()).toMatchObject({ error })
})

it('answers a refused rule with its code', async () => {
  const id = await newOrder()
  const response = await send('POST', `/api/orders/${id}/complete`, { payment: null })
  expect(response.status).toBe(422)
  expect(await response.json()).toEqual({ error: 'nothing_received' })
})

// Without the JSON content type, Hono drops the body: the payment must not be lost in silence.
it('refuses to complete an order when the body is not sent as JSON', async () => {
  const id = await newOrder({ deposit: payment })
  const response = await app.request(
    `/api/orders/${id}/complete`,
    {
      method: 'POST',
      headers: { 'content-type': 'text/plain', 'sec-fetch-site': 'same-origin' },
      body: JSON.stringify({ payment }),
    },
    env,
  )
  expect(response.status).toBe(400)
  expect(await get(`/api/orders/${id}`)).toMatchObject({ status: 'open', receivedCents: 9000 })
})

it('refuses a form submitted by another site', async () => {
  const id = await newOrder()
  const response = await app.request(
    `/api/orders/${id}/cancel`,
    {
      method: 'POST',
      headers: { origin: 'https://other.example', 'sec-fetch-site': 'cross-site' },
    },
    env,
  )
  expect(response.status).toBe(403)
  expect(await response.json()).toEqual({ error: 'forbidden' })
  expect(await get(`/api/orders/${id}`)).toMatchObject({ status: 'open' })
})

it('creates one order when the same request arrives twice', async () => {
  const id = ulid()
  const customer = { name: 'Dora Fictícia', phone: newPhone() }
  expect(await newOrder({ id, customer, deposit: payment })).toBe(id)
  expect(await newOrder({ id, customer, deposit: payment })).toBe(id)

  expect(await get(`/api/orders/${id}`)).toMatchObject({ receivedCents: payment.amountCents })
  const names = (await get<{ name: string }[]>('/api/customers')).map(({ name }) => name)
  expect(names.filter((name) => name === customer.name)).toHaveLength(1)
})
