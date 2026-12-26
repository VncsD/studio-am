import { expect, it } from 'vitest'
import app from './index'

it('answers the health check', async () => {
  const response = await app.request('/api/health')

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ ok: true })
})
