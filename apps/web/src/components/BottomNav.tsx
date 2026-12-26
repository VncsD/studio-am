import { Link } from '@tanstack/react-router'
import { Calendar, CircleDollarSign, House, Plus } from 'lucide-react'
import { ptBR } from '../i18n/pt-BR'

const items = [
  { to: '/', label: ptBR.nav.home, Icon: House },
  { to: '/orders', label: ptBR.nav.orders, Icon: Calendar },
  { to: '/receivables', label: ptBR.nav.receivables, Icon: CircleDollarSign },
  { to: '/new-order', label: ptBR.nav.newOrder, Icon: Plus },
] as const

/** Always at the bottom, within reach of the thumb. */
export function BottomNav() {
  return (
    <nav
      aria-label={ptBR.nav.label}
      // The inset keeps the items above the iPhone home indicator.
      className="flex border-border border-t bg-surface px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      {items.map(({ to, label, Icon }) => (
        // On the current page, Link sets aria-current="page", which drives the color. Every path
        // starts with "/", so Home only counts as current on an exact match.
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: to === '/' }}
          className="flex min-h-15 flex-1 flex-col items-center justify-center gap-1 rounded-xl font-semibold text-[13px] text-muted-foreground aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary-strong"
        >
          <Icon aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  )
}
