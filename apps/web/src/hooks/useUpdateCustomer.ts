import type { UpdateCustomer } from '@studio-am/shared'
import { api, ensureOk } from '../lib/api'
import { useSave } from './useSave'

export function useUpdateCustomer(id: string) {
  return useSave(async (changes: UpdateCustomer): Promise<void> => {
    await api.customers[':id'].$patch({ param: { id }, json: changes }).then(ensureOk)
  })
}
