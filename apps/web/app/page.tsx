import Link from "next/link"
import { redirect } from "next/navigation"

import { Button } from "@workspace/ui/components/button"

import { DestinationFinder } from "@/components/home/destination-finder"
import { Logo } from "@/components/logo"
import { ThemeToggle } from "@/components/theme-toggle"
import { LOGIN_PATH, MY_TRIPS_PATH } from "@/lib/paths"
import { getSessionUser } from "@/lib/session"

// The home page. For someone who is logged in it is My trips (issue #20); a visitor can search for
// a city before having an account (US-04).
export default async function HomePage() {
  if (await getSessionUser()) redirect(MY_TRIPS_PATH)

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4">
          <Logo />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="outline" size="sm" asChild>
              <Link href={LOGIN_PATH}>Log in</Link>
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-4 py-12 md:py-20">
        <div className="flex flex-col gap-3">
          <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
            Where do you want to go?
          </h1>
          <p className="text-muted-foreground">
            Find a city, then plan the trip together: one shared itinerary for
            the whole group.
          </p>
        </div>
        <DestinationFinder />
      </main>
    </div>
  )
}
