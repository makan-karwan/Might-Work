import { Skeleton } from "@workspace/ui/components/skeleton"

// Stands in for the trip page while it loads: the header, then the Members section.
export default function Loading() {
  return (
    <div className="flex flex-col gap-6" role="status">
      <span className="sr-only">Loading the trip…</span>
      <Skeleton className="h-9 w-28" />
      <div className="flex flex-col gap-8">
        <Skeleton className="h-52" />
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <Skeleton className="h-72" />
          <Skeleton className="h-56" />
        </div>
      </div>
    </div>
  )
}
