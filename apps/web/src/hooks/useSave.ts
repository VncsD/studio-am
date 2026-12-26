import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'

/**
 * Every change to the data goes through here. A query reads and may run at any time; a mutation
 * changes something and only runs when called.
 */
export function useSave<Input, Result>(send: (input: Input) => Promise<Result>) {
  const queryClient = useQueryClient()
  // `disabled` on a button only takes effect when React draws again, and a second tap can arrive
  // before that. A ref changes at once.
  const isSending = useRef(false)

  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: send,
    // Also after an error: the data may have changed elsewhere, or been saved without an answer.
    onSettled: (_result, error) => {
      const reloaded = queryClient.invalidateQueries()
      // Returning the promise keeps the action pending until the new data is on the screen. Closing
      // over the old data would look like nothing was saved. An error is shown right away.
      return error ? undefined : reloaded
    },
  })

  const save = (input: Input, onSuccess: (result: Result) => void) => {
    if (isSending.current) return
    isSending.current = true
    mutate(input, {
      onSuccess,
      onSettled: () => {
        isSending.current = false
      },
    })
  }

  return { save, isPending, error, reset }
}
