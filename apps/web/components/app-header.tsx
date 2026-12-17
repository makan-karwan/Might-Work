import Link from "next/link"

import { Button } from "@workspace/ui/components/button"

import { Logo } from "@/components/logo"
import { ThemeToggle } from "@/components/theme-toggle"
import { UserMenu } from "@/components/user-menu"
import { MY_TRIPS_PATH, NEW_TRIP_PATH } from "@/lib/paths"
import { getSessionUser } from "@/lib/session"

// The signed-in header offers account and theme controls, with trip links after setup.
export async function AppHeader() {
  const user = await getSessionUser()
  const canBrowse = user !== null && !user.needsSetup

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4">
        <div className="flex items-center gap-6">
          <Logo />
          {canBrowse && (
            <nav
              aria-label="Main"
              className="hidden items-center gap-1 sm:flex"
            >
              <Button variant="ghost" size="sm" asChild>
                <Link href={MY_TRIPS_PATH}>My trips</Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link href={NEW_TRIP_PATH}>New trip</Link>
              </Button>
            </nav>
          )}
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user && (
            <UserMenu
              user={{ id: user.id, name: user.name, email: user.email }}
              needsSetup={user.needsSetup}
            />
          )}
        </div>
      </div>
    </header>
  )
}
