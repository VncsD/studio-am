import { Link } from '@tanstack/react-router'
import { Calendar, CircleDollarSign, House, Plus, Settings } from 'lucide-react'
import { useReceivables } from '../hooks/useReceivables'
import { ptBR } from '../i18n/pt-BR'

const items = [
  { to: '/', label: ptBR.nav.home, Icon: House },
  { to: '/orders', label: ptBR.nav.orders, Icon: Calendar },
  { to: '/receivables', label: ptBR.nav.receivables, Icon: CircleDollarSign },
] as const

const itemClass =
  'flex min-h-15 flex-1 flex-col items-center justify-center gap-1 rounded-xl font-semibold text-[13px] text-muted-foreground aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary-strong md:min-h-17 md:w-full md:flex-none lg:flex-row'
const sidebarItemClass = 'lg:min-h-12 lg:justify-start lg:gap-3 lg:px-3.5 lg:text-[15px]'

/**
 * On a phone, at the bottom, within reach of the thumb. On a tablet, a narrow bar on the left. On
 * desktop, a wide one, with "Novo pedido" as its main button.
 */
export function MainNav() {
  const owed = useReceivables().data?.length ?? 0

  return (
    <nav
      aria-label={ptBR.nav.label}
      // The insets keep the items away from the iPhone home indicator, clock and camera.
      className="order-last flex border-border border-t bg-surface px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:order-first md:w-[calc(6rem+env(safe-area-inset-left))] md:shrink-0 md:flex-col md:items-center md:gap-2 md:overflow-y-auto md:border-t-0 md:border-r md:pt-[max(1.5rem,env(safe-area-inset-top))] md:pl-[calc(0.5rem+env(safe-area-inset-left))] lg:w-58 lg:gap-1 lg:px-4"
    >
      <div className="mb-3 hidden lg:-order-2 items-center gap-2.5 md:flex lg:mb-6 lg:w-full lg:px-1">
        <img src="/icons/icon-192.png" alt="" className="size-11 rounded-xl" />
        <span className="hidden font-bold font-heading text-[19px] text-primary-strong lg:inline">
          {ptBR.appName}
        </span>
      </div>
      {items.map(({ to, label, Icon }) => (
        // On the current page, Link sets aria-current="page", which drives the color. Every path
        // starts with "/", so Home only counts as current on an exact match.
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: to === '/' }}
          className={`${itemClass} ${sidebarItemClass}`}
        >
          <Icon aria-hidden="true" />
          {label}
          {to === '/receivables' && owed > 0 && (
            <span className="ml-auto hidden min-w-6 rounded-full bg-peach-soft px-2 py-0.5 text-center text-[13px] text-peach-text lg:inline">
              {owed}
            </span>
          )}
        </Link>
      ))}
      <Link
        to="/new-order"
        className={`${itemClass} lg:-order-1 lg:mb-5 lg:min-h-13 lg:justify-center lg:gap-2 lg:rounded-[14px] lg:bg-primary lg:px-5 lg:text-base lg:text-white lg:aria-[current=page]:bg-primary-strong lg:aria-[current=page]:text-white`}
      >
        <Plus aria-hidden="true" />
        <span className="lg:hidden">{ptBR.nav.newOrder}</span>
        <span className="hidden lg:inline">{ptBR.newOrder.title}</span>
      </Link>
      <Link to="/settings" className={`${itemClass} ${sidebarItemClass}`}>
        <Settings aria-hidden="true" />
        {ptBR.nav.settings}
      </Link>
    </nav>
  )
}
