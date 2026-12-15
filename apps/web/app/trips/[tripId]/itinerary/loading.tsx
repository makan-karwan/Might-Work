// Loading placeholder while the trip itinerary is fetched on the server.
export default function TripItineraryLoading() {
  return (
    <main className="min-h-svh bg-muted/40 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl animate-pulse space-y-6">
        <div className="h-9 w-32 bg-muted" />
        <div className="h-36 border border-border bg-card p-6" />
        <div className="flex items-center justify-between gap-4">
          <div className="h-8 w-64 bg-muted" />
          <div className="h-9 w-28 bg-muted" />
        </div>
        <div className="space-y-4">
          <div className="h-40 border border-border bg-card" />
          <div className="h-40 border border-border bg-card" />
        </div>
      </div>
    </main>
  )
}
