import type { CreateOrder } from '@studio-am/shared'
import { api, ensureOk } from '../lib/api'
import { useSave } from './useSave'

export function useCreateOrder() {
  return useSave(async (order: CreateOrder) => {
    const response = await api.orders.$post({ json: order }).then(ensureOk)
    return response.json()
  })
}
