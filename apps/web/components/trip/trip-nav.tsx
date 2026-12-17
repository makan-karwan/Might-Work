"use client"

import Link from "next/link"
import { useParams, usePathname } from "next/navigation"

import {
  activityPath,
  expensesPath,
  itineraryPath,
  tripPath,
} from "@/lib/paths"

// The pages of one trip, in the order they are shown.
const TRIP_PAGES = [
  { label: "Overview", path: tripPath },
  { label: "Itinerary", path: itineraryPath },
  { label: "Expenses", path: expensesPath },
  { label: "Activity", path: activityPath },
]

// The tabs at the top of every page of a trip. The trip comes from the address, so the loading
// states can show the tabs too and they stay in place while the next page loads.
export function TripNav() {
  const { tripId } = useParams<{ tripId: string }>()
  const pathname = usePathname()

  return (
    <nav aria-label="Trip" className="border-b">
      <ul className="flex flex-wrap gap-x-3 sm:gap-x-6">
        {TRIP_PAGES.map(({ label, path }) => (
          <li key={label}>
            <Link
              href={path(tripId)}
              aria-current={pathname === path(tripId) ? "page" : undefined}
              className="block border-b-2 border-transparent py-3 text-xs font-semibold tracking-widest text-muted-foreground uppercase transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:border-primary aria-[current=page]:text-foreground"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
