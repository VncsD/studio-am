import { ptBR } from '../i18n/pt-BR'

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <p>{ptBR.loadError}</p>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-12 rounded-[14px] bg-primary px-5 font-semibold text-white"
      >
        {ptBR.retry}
      </button>
    </div>
  )
}
