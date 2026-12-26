import { createRootRoute, Outlet } from '@tanstack/react-router'
import { BottomNav } from '../components/BottomNav'
import { NotFound } from '../components/NotFound'

// The frame around every screen: <Outlet /> is replaced by the current route, the menu stays put.
export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
})

function RootLayout() {
  return (
    // dvh follows Safari's toolbar as it shows and hides; vh does not, and would hide the menu.
    <div className="mx-auto flex h-dvh max-w-lg flex-col">
      <Outlet />
      <BottomNav />
    </div>
  )
}
