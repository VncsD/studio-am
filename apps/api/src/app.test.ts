import { env } from 'cloudflare:workers'
import { expect, it } from 'vitest'
import { app } from './app'

it('answers the health check', async () => {
  const response = await app.request('/api/health', {}, env)

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ ok: true })
})
