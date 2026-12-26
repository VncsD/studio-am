// The feed address is its only protection (docs/02-architecture.md, "Security"; ADR 057 and 059).
import { env } from 'cloudflare:workers'
import { expect, it } from 'vitest'
import { app } from '../app'

const token = env.ICS_TOKEN as string
const feed = (file: string, bindings: object = env) =>
  app.request(`/calendar/${file}`, {}, bindings)

const send = async (path: string, body: unknown) => {
  const response = await app.request(
    path,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    env,
  )
  expect(response.ok).toBe(true)
  return response
}

it('serves the address given to Settings, with history and without phones or amounts', async () => {
  const response = await send('/api/orders', {
    customer: { name: 'Elisa Fictícia', phone: '+5500900000731' },
    description: 'Torta antiga',
    dueDate: '2025-03-10',
    duePeriod: 'afternoon',
    deposit: { amountCents: 7331, paidOn: '2025-03-01' },
  })
  const { id } = await response.json<{ id: string }>()
  await send(`/api/orders/${id}/complete`, {
    payment: { amountCents: 6113, paidOn: '2025-03-10' },
  })

  const { path } = await (await app.request('/api/calendar', {}, env)).json<{ path: string }>()
  expect(path).toBe(`/calendar/${token}.ics`)

  const calendar = await app.request(path, {}, env)
  expect(calendar.status).toBe(200)
  expect(calendar.headers.get('content-type')).toContain('text/calendar')
  // The random ids could hold any digits by chance.
  const text = (await calendar.text()).replace(/\r\n[ \t]/g, '').replace(/^UID:.*$/gm, '')
  expect(text).toContain('Elisa Fictícia · Torta antiga')
  expect(text).not.toContain('900000731')
  // Deposit, final payment and total, in cents or in reais.
  expect(text).not.toMatch(/7331|73[.,]31|6113|61[.,]13|13444|134[.,]44|R\$/)
})

it.each([
  ['a wrong token', token, `${'x'.repeat(token.length)}.ics`],
  ['no token configured', undefined, 'undefined.ics'],
  ['a configured token with 31 characters', 'a'.repeat(31), `${'a'.repeat(31)}.ics`],
])('answers 404 for %s', async (_, configured, file) => {
  expect((await feed(file, { ...env, ICS_TOKEN: configured })).status).toBe(404)
})

it('needs the login for the address in production, but not for the feed itself', async () => {
  const prod = {
    ...env,
    ACCESS: 'on',
    ACCESS_TEAM_DOMAIN: 'fictional.cloudflareaccess.com',
    ACCESS_AUD: 'our-app',
  }

  const settings = await app.request('/api/calendar', {}, prod)
  expect(settings.status).toBe(401)
  expect(await settings.text()).not.toContain(token)
  expect((await feed(`${token}.ics`, prod)).status).toBe(200)
})
