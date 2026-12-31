import { createFileRoute } from '@tanstack/react-router'
import { SalesDashboard } from '../components/SalesDashboard'

export const Route = createFileRoute('/')({
  // The selected year lives in the URL (?year=2026). Anything that is not a year counts as none.
  validateSearch: (search: Record<string, unknown>): { year?: number } => {
    const year = Number(search.year)
    return { year: Number.isInteger(year) && year > 0 ? year : undefined }
  },
  component: HomePage,
})

function HomePage() {
  const { year } = Route.useSearch()
  return <SalesDashboard year={year} />
}
