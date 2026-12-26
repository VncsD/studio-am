import { ptBR } from '../i18n/pt-BR'
import { Button } from './Button'

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <p>{ptBR.loadError}</p>
      <Button onClick={onRetry}>{ptBR.retry}</Button>
    </div>
  )
}
