import { saoPauloDate } from '@studio-am/shared'
import { useEffect, useState } from 'react'

/**
 * Today in São Paulo. The iPhone keeps an installed app in memory for days, so the date is read
 * again whenever she comes back to it. Otherwise the app could open in the morning on yesterday.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => saoPauloDate(new Date()))

  // An effect, because this subscribes to something outside React. The returned function undoes it
  // when the component leaves the screen. Setting the same string again does not re-render.
  useEffect(() => {
    const refresh = () => setToday(saoPauloDate(new Date()))
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [])

  return today
}
