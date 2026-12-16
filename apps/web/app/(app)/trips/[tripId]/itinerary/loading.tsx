import { Skeleton } from "@workspace/ui/components/skeleton"

import { BackLink } from "@/components/back-link"
import { TripNav } from "@/components/trip/trip-nav"
import { MY_TRIPS_PATH } from "@/lib/paths"

// Stands in for the itinerary while it loads: the trip summary, the toolbar, then the days.
export default function TripItineraryLoading() {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <div className="space-y-6" role="status">
        <span className="sr-only">Loading the itinerary…</span>
        <Skeleton className="h-44" />
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-8 w-64 max-w-[50%]" />
          <Skeleton className="h-9 w-28" />
        </div>
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    </div>
  )
}
