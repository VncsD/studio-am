import { useCustomers } from '../hooks/useCustomers'
import { ptBR } from '../i18n/pt-BR'
import { CustomerForm } from './CustomerForm'
import { LoadError } from './LoadError'

export function EditCustomer({ id, onDone }: { id: string; onDone: () => void }) {
  const { data: customers, isPending } = useCustomers()

  if (isPending) return <p className="text-muted-foreground">{ptBR.loading}</p>
  if (!customers) return <LoadError />

  const customer = customers.find((customer) => customer.id === id)
  if (!customer) return <p>{ptBR.customers.notFound}</p>
  return <CustomerForm customer={customer} onDone={onDone} />
}
