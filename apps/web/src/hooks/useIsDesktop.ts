import { useSyncExternalStore } from 'react'

// The same width as Tailwind's `lg`. Prefer `lg:` classes: this is only for behavior CSS cannot do.
const query = window.matchMedia('(min-width: 64rem)')

function subscribe(onChange: () => void) {
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Reads a value that lives outside React (here, in the browser) and redraws when it changes. */
export const useIsDesktop = (): boolean => useSyncExternalStore(subscribe, () => query.matches)
