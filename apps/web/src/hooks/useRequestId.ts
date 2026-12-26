import { useRef } from 'react'
import { ulid } from 'ulid'

/**
 * An id for what is about to be sent. The same content keeps its id until `forget`, so when she
 * tries again after no answer, the API recognizes the request and does not save it twice.
 */
export function useRequestId() {
  const last = useRef<{ content: string; id: string }>(undefined)

  return {
    idFor: (value: unknown): string => {
      const content = JSON.stringify(value)
      if (last.current?.content !== content) last.current = { content, id: ulid() }
      return last.current.id
    },
    /** Once saved, the same content is something new: a second payment of R$ 50 is possible. */
    forget: () => {
      last.current = undefined
    },
  }
}
