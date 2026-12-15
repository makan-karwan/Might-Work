import { Skeleton } from "@workspace/ui/components/skeleton"

import { BackLink } from "@/components/back-link"
import { TripNav } from "@/components/trip/trip-nav"
import { MY_TRIPS_PATH } from "@/lib/paths"

// Stands in for the expenses page while it loads: the form, then the balances and the history.
export default function ExpensesLoading() {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <div className="space-y-6" role="status">
        <span className="sr-only">Loading the expenses…</span>
        <Skeleton className="h-20 w-72" />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <Skeleton className="h-128" />
          <div className="space-y-6">
            <Skeleton className="h-72" />
            <Skeleton className="h-64" />
          </div>
        </div>
      </div>
    </div>
  )
}
