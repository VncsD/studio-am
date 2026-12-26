import { env } from 'cloudflare:workers'
import { ulid } from 'ulid'
import { expect, it } from 'vitest'
import { app } from '../app'
import { createDb } from '../db/client'
import { customers } from '../db/schema'

const patch = (id: string, body: object) =>
  app.request(
    `/api/customers/${id}`,
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    env,
  )

const find = async (id: string) =>
  (await (await app.request('/api/customers', {}, env)).json<{ id: string }[]>()).find(
    (customer) => customer.id === id,
  )

it('edits a customer, without repeating the name or phone of another one', async () => {
  const [ana, bia] = [ulid(), ulid()]
  await createDb(env.DB)
    .insert(customers)
    .values([
      { id: ana, name: 'Ana Fictícia', phone: '+5500900000701' },
      { id: bia, name: 'Bia Fictícia' },
    ])

  // The same name in another case is still hers.
  expect((await patch(bia, { name: 'BIA Fictícia', phone: '+5500900000702' })).status).toBe(204)
  const saved = { id: bia, name: 'BIA Fictícia', phone: '+5500900000702' }
  expect(await find(bia)).toEqual(saved)

  for (const [change, status, error] of [
    [{ name: 'ana fictícia' }, 409, 'customer_name_taken'],
    [{ phone: '+5500900000701' }, 409, 'customer_phone_taken'],
    [{ phone: null }, 400, 'invalid_input'],
  ] as const) {
    const response = await patch(bia, change)
    expect(response.status).toBe(status)
    expect(await response.json()).toMatchObject({ error })
  }
  expect(await find(bia)).toEqual(saved)
  expect((await patch(ulid(), { name: 'Ninguém' })).status).toBe(422)
})
