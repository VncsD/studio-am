import type { AppType } from '@studio-am/api'
import { hc, type InferResponseType } from 'hono/client'
import { ptBR } from '../i18n/pt-BR'

/** Typed client: routes, inputs and responses come from the API's own code. */
export const api = hc<AppType>('/', {
  // Asks Cloudflare Access for a 401 when the login expires. Otherwise it redirects to the login page
  // on another site, which `fetch` cannot follow and looks like a lost connection.
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
}).api

export type OrderSummary = InferResponseType<typeof api.orders.$get, 200>[number]

export type OrderDetails = InferResponseType<(typeof api.orders)[':id']['$get'], 200>

export type Customer = InferResponseType<typeof api.customers.$get, 200>[number]

export type SalesSummary = InferResponseType<typeof api.sales.$get, 200>

/** A refusal from the API. `code` is e.g. `invalid_status`; the UI turns it into pt-BR. */
export class ApiError extends Error {
  override name = 'ApiError'

  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code)
  }
}

/**
 * Whether the API said no, so nothing was saved. With no answer or a server failure (5xx) the change
 * may have been saved anyway.
 */
export const isRefusal = (error: Error): error is ApiError =>
  error instanceof ApiError && error.status < 500

/** The pt-BR message for an error thrown by a query or mutation. */
export function errorMessage(error: Error): string {
  if (!isRefusal(error)) return ptBR.errors.unknownResult
  const messages: Record<string, string> = ptBR.errors
  return messages[error.code] ?? ptBR.errors.default
}

/** `fetch` does not fail on a 4xx or 5xx, and TanStack Query only knows about thrown errors. */
export async function ensureOk<T extends { ok: boolean; status: number; json(): Promise<unknown> }>(
  response: T,
): Promise<Extract<T, { ok: true }>> {
  if (response.ok) return response as Extract<T, { ok: true }>
  // From Access itself, which does not answer with our JSON, or from our API.
  if (response.status === 401) throw new ApiError('signed_out', 401)
  const body = await response.json().catch(() => null)
  const code = body && typeof body === 'object' && 'error' in body ? String(body.error) : 'internal'
  throw new ApiError(code, response.status)
}
