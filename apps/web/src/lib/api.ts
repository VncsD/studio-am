import type { AppType } from '@studio-am/api'
import { hc, type InferResponseType } from 'hono/client'
import { ptBR } from '../i18n/pt-BR'

/** Typed client: routes, inputs and responses come from the API's own code. */
export const api = hc<AppType>('/').api

export type OrderSummary = InferResponseType<typeof api.orders.$get, 200>[number]

export type OrderDetails = InferResponseType<(typeof api.orders)[':id']['$get'], 200>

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

/** The pt-BR message for an error thrown by a query or mutation. */
export function errorMessage(error: Error): string {
  const messages: Record<string, string> = ptBR.errors
  return (error instanceof ApiError && messages[error.code]) || ptBR.errors.default
}

/** `fetch` does not fail on a 4xx or 5xx, and TanStack Query only knows about thrown errors. */
export async function ensureOk<T extends { ok: boolean; status: number; json(): Promise<unknown> }>(
  response: T,
): Promise<Extract<T, { ok: true }>> {
  if (response.ok) return response as Extract<T, { ok: true }>
  const body = await response.json().catch(() => null)
  const code = body && typeof body === 'object' && 'error' in body ? String(body.error) : 'internal'
  throw new ApiError(code, response.status)
}
