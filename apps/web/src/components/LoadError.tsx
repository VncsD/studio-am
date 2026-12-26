import { ptBR } from '../i18n/pt-BR'
import { Button } from './Button'

export function LoadError() {
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <p>{ptBR.loadError}</p>
      {/* The whole page, not just the query: if the login expired, this is what opens it again. */}
      <Button onClick={() => window.location.reload()}>{ptBR.retry}</Button>
    </div>
  )
}
