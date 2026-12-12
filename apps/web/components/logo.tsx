import Link from "next/link"
import { PlaneTakeoffIcon } from "lucide-react"

import { MY_TRIPS_PATH } from "@/lib/paths"

// The Rebaz name and mark at the top of every page; it leads back to My trips.
export function Logo() {
  return (
    <Link
      href={MY_TRIPS_PATH}
      className="flex items-center gap-2.5 text-sm font-semibold tracking-widest uppercase outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span className="flex size-8 items-center justify-center bg-primary text-primary-foreground">
        <PlaneTakeoffIcon className="size-4" aria-hidden />
      </span>
      Rebaz
    </Link>
  )
}
