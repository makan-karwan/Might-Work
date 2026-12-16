import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"

import { BackLink } from "@/components/back-link"
import { TripNav } from "@/components/trip/trip-nav"
import { expensesPath, MY_TRIPS_PATH } from "@/lib/paths"
import { requireUser } from "@/lib/session"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"
import { getTripChanges } from "@/lib/trip-changes"

import { loadExpensePageData } from "./expense-page-data"
import { ExpensesLive } from "./expenses-live"

export const metadata: Metadata = { title: "Expenses" }

// A trip's shared expenses (US-17, US-18). A visitor logs in first and then comes back here; someone
// who is not on the trip gets "Trip not found", like on the trip's other pages.
export default async function ExpensesPage({
  params,
}: {
  params: Promise<{ tripId: string }>
}) {
  const { tripId } = await params
  await requireUser(expensesPath(tripId))
  // Read the cursor before the page data so a concurrent change is never skipped.
  const changes = await getTripChanges(tripId)
  const result = await loadExpensePageData(tripId)
  if (!result.ok) {
    if (result.error === TRIP_NOT_FOUND) notFound()
    return <ExpensesError message={result.error} />
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <ExpensesLive
        tripId={tripId}
        initialData={result.data}
        initialCursor={changes.ok ? changes.data.cursor : undefined}
      />
    </div>
  )
}

function ExpensesError({ message }: { message: string }) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <h1 className="text-2xl font-semibold">Expenses unavailable</h1>
      <Alert variant="destructive">
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    </div>
  )
}
