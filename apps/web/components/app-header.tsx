import Link from "next/link"

import { Button } from "@workspace/ui/components/button"

import { Logo } from "@/components/logo"
import { UserMenu } from "@/components/user-menu"
import { MY_TRIPS_PATH, NEW_TRIP_PATH } from "@/lib/paths"
import { getSessionUser } from "@/lib/session"

// The bar at the top of every page for logged-in people: the logo, links and the account menu.
// Someone who still has to finish signing up only sees the logo and the account menu.
export async function AppHeader() {
  const user = await getSessionUser()
  const canBrowse = user !== null && !user.needsSetup

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4">
        <div className="flex items-center gap-6">
          <Logo />
          {canBrowse && (
            <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
              <Button variant="ghost" size="sm" asChild>
                <Link href={MY_TRIPS_PATH}>My trips</Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link href={NEW_TRIP_PATH}>New trip</Link>
              </Button>
            </nav>
          )}
        </div>
        {user && (
          <UserMenu
            user={{ id: user.id, name: user.name, email: user.email }}
            needsSetup={user.needsSetup}
          />
        )}
      </div>
    </header>
  )
}
