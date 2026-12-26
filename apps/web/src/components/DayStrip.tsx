import { Link } from '@tanstack/react-router'
import { ptBR } from '../i18n/pt-BR'
import { dayOfMonth, longDay, plusDays, shortWeekday } from '../lib/dates'

/** The next seven days. Tapping the selected day again goes back to showing them all. */
export function DayStrip({ today, selected }: { today: string; selected: string | undefined }) {
  const days = Array.from({ length: 7 }, (_, index) => plusDays(today, index))

  return (
    <nav aria-label={ptBR.orders.days} className="flex gap-1 md:gap-1.5">
      {days.map((day) => {
        const isSelected = day === selected
        return (
          <Link
            key={day}
            to="/orders"
            search={{ day: isSelected ? undefined : day }}
            // Changing the filter is not a new page: the back gesture should leave the screen.
            replace
            aria-label={longDay(day)}
            aria-current={isSelected ? 'date' : undefined}
            className={`flex min-h-15 flex-1 flex-col md:w-16 md:flex-none items-center justify-center gap-1 rounded-[14px] font-medium text-[13px] ${
              isSelected ? 'bg-background text-primary-strong' : 'bg-primary-strong text-white'
            }`}
          >
            <span>{shortWeekday(day)}</span>
            <span className="font-semibold text-lg leading-none">{dayOfMonth(day)}</span>
          </Link>
        )
      })}
    </nav>
  )
}
