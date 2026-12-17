import { Skeleton } from "@workspace/ui/components/skeleton"

import { BackLink } from "@/components/back-link"
import { TripNav } from "@/components/trip/trip-nav"
import { MY_TRIPS_PATH } from "@/lib/paths"

// Stands in for the trip page while it loads: the header, the expenses, then the itinerary.
export default function Loading() {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <div className="flex flex-col gap-8" role="status">
        <span className="sr-only">Loading the trip…</span>
        <Skeleton className="h-52" />
        <Skeleton className="h-48" />
        <Skeleton className="h-72" />
      </div>
    </div>
  )
}
