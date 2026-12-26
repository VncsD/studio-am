import { createRootRoute, Outlet } from '@tanstack/react-router'
import { MainNav } from '../components/MainNav'
import { NotFound } from '../components/NotFound'

// The frame around every screen: <Outlet /> is replaced by the current route, the menu stays put.
export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
})

function RootLayout() {
  return (
    // dvh follows Safari's toolbar as it shows and hides; vh does not, and would hide the menu.
    <div className="flex h-dvh flex-col md:flex-row">
      <MainNav />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Outlet />
      </div>
    </div>
  )
}
