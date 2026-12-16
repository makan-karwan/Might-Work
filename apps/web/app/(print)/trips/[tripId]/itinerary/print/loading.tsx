import { Skeleton } from "@workspace/ui/components/skeleton"

// Stands in for the printable itinerary while it loads: the trip heading, then the days.
export default function ItineraryExportLoading() {
  return (
    <main className="mx-auto max-w-3xl space-y-8 px-6 py-10" role="status">
      <span className="sr-only">Preparing the itinerary for printing…</span>
      <Skeleton className="h-28" />
      <Skeleton className="h-40" />
      <Skeleton className="h-40" />
    </main>
  )
}
