import { createFileRoute } from '@tanstack/react-router'
import { OpenFirstOrder } from '../components/OpenFirstOrder'
import { useReceivables } from '../hooks/useReceivables'

export const Route = createFileRoute('/receivables/')({ component: NoOrderOpen })

function NoOrderOpen() {
  const { data, isPending } = useReceivables()

  return <OpenFirstOrder to="/receivables/$orderId" firstId={data?.[0]?.id} isPending={isPending} />
}
