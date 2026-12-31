import { Link } from '@tanstack/react-router'
import { ptBR } from '../i18n/pt-BR'

/** One button per year. With a single year there is nothing to choose. */
export function YearPicker({ years, selected }: { years: number[]; selected: number }) {
  if (years.length < 2) return null

  return (
    <nav aria-label={ptBR.home.years} className="flex shrink-0 gap-2 overflow-x-auto">
      {years.toReversed().map((year) => (
        <Link
          key={year}
          to="/"
          search={{ year }}
          // Changing the filter is not a new page: the back gesture should leave the screen.
          replace
          aria-current={year === selected ? 'true' : undefined}
          className={`grid min-h-11 min-w-20 place-items-center rounded-[14px] border-[1.5px] font-semibold tabular-nums ${
            year === selected
              ? 'border-primary bg-primary text-white'
              : 'border-border bg-surface text-primary-strong'
          }`}
        >
          {year}
        </Link>
      ))}
    </nav>
  )
}
