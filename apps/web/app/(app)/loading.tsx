import { Skeleton } from "@workspace/ui/components/skeleton"

// How many placeholder cards stand in for the page while it loads.
const SKELETON_CARDS = 3

// Shown straight away while a page's data loads, so a click never seems to do nothing.
export default function Loading() {
  return (
    <div className="flex flex-col gap-10" role="status">
      <span className="sr-only">Loading…</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: SKELETON_CARDS }, (_, index) => (
          <Skeleton key={index} className="h-64" />
        ))}
      </div>
    </div>
  )
}
