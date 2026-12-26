import { formatPhone } from '@studio-am/shared'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useCustomers } from '../hooks/useCustomers'
import { ptBR } from '../i18n/pt-BR'
import { LoadError } from './LoadError'

export function CustomerList() {
  const { data: customers, isPending } = useCustomers()

  if (isPending) return <p className="text-muted-foreground">{ptBR.loading}</p>
  if (!customers) return <LoadError />
  if (customers.length === 0) return <p>{ptBR.customers.empty}</p>

  return (
    <ul className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3">
      {customers.map(({ id, name, phone }) => (
        <li key={id}>
          <Link
            to="/settings/customers/$customerId"
            params={{ customerId: id }}
            className="flex min-h-17 items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3"
          >
            <span className="min-w-0 flex-1">
              <span className="block break-words font-semibold">{name}</span>
              <span className="text-[15px] text-muted-foreground tabular-nums">
                {phone ? formatPhone(phone) : ptBR.orderForm.withoutPhone}
              </span>
            </span>
            <ChevronRight aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
