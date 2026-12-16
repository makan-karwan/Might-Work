import TripNotFound from "@/app/(app)/trips/[tripId]/not-found"

// The same "Trip not found" as the trip's other pages (NFR-03), padded since this page has no app frame.
export default function ExportTripNotFound() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <TripNotFound />
    </main>
  )
}
