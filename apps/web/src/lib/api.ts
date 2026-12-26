import type { AppType } from '@studio-am/api'
import { hc, type InferResponseType } from 'hono/client'

/** Typed client: routes, inputs and responses come from the API's own code. */
export const api = hc<AppType>('/').api

export type OrderSummary = InferResponseType<typeof api.orders.$get, 200>[number]

/** A refusal from the API. `code` is e.g. `invalid_status`; the UI turns it into pt-BR. */
export class ApiError extends Error {
  override name = 'ApiError'

  constructor(readonly code: string) {
    super(code)
  }
}

/** `fetch` does not fail on a 4xx or 5xx, and TanStack Query only knows about thrown errors. */
export async function ensureOk<T extends { ok: boolean; json(): Promise<unknown> }>(
  response: T,
): Promise<Extract<T, { ok: true }>> {
  if (response.ok) return response as Extract<T, { ok: true }>
  const body = await response.json().catch(() => null)
  const code = body && typeof body === 'object' && 'error' in body ? String(body.error) : 'internal'
  throw new ApiError(code)
}
