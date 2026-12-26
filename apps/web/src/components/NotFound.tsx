import { Link } from '@tanstack/react-router'
import { ptBR } from '../i18n/pt-BR'
import { Screen } from './Screen'

export function NotFound() {
  return (
    <Screen title={ptBR.notFound.title}>
      <Link to="/" className="font-semibold text-primary underline">
        {ptBR.notFound.back}
      </Link>
    </Screen>
  )
}
