import { Skeleton } from "@workspace/ui/components/skeleton"

import { BackLink } from "@/components/back-link"
import { TripNav } from "@/components/trip/trip-nav"
import { MY_TRIPS_PATH } from "@/lib/paths"

// Keep the trip tabs available while the history loads.
export default function ActivityLoading() {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <div role="status" className="space-y-6">
        <span className="sr-only">Loading activity…</span>
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-48" />
      </div>
    </div>
  )
}
