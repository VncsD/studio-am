import { useCanGoBack, useRouter } from '@tanstack/react-router'
import { ChevronLeft } from 'lucide-react'
import { ptBR } from '../i18n/pt-BR'

/** Goes to the previous screen as it was, filter included. Opened from a link, goes to the list. */
export function BackButton({ fallback }: { fallback: '/' | '/orders' | '/receivables' }) {
  const router = useRouter()
  const canGoBack = useCanGoBack()

  return (
    <button
      type="button"
      aria-label={ptBR.order.back}
      onClick={() => (canGoBack ? router.history.back() : router.navigate({ to: fallback }))}
      className="-ml-2.5 grid size-11 place-items-center"
    >
      <ChevronLeft aria-hidden="true" />
    </button>
  )
}
