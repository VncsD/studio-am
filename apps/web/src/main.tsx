import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ApiError } from './lib/api'
import { routeTree } from './routeTree.gen'
import './styles.css'

// Keeps the API responses in memory: screens open with what is cached and refresh in the background.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Trying again helps with a bad connection or a server failure, not when the API refused
      // the request (4xx, e.g. order not found).
      retry: (failures, error) =>
        !(error instanceof ApiError && error.status < 500) && failures < 3,
    },
    // By default a change made offline waits and is sent when the signal returns, maybe long after
    // she gave up on it. Fail right away instead.
    mutations: { networkMode: 'always' },
  },
})
const router = createRouter({ routeTree })

// Tells TypeScript which routes exist, so a <Link> to a missing one is a type error.
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
