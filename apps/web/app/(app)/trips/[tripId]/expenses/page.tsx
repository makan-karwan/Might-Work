import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"

import { BackLink } from "@/components/back-link"
import { TripNav } from "@/components/trip/trip-nav"
import { expensesPath, MY_TRIPS_PATH } from "@/lib/paths"
import { requireUser } from "@/lib/session"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"
import { getTripChanges } from "@/lib/trip-changes"

import { ExpensesLive } from "./expenses-live"
import { loadExpensePageData } from "./expense-page-data"

export const metadata: Metadata = { title: "Expenses" }

function ExpensesUnavailable({ message }: { message: string }) {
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

export default async function ExpensesPage({
  params,
}: {
  params: Promise<{ tripId: string }>
}) {
  const { tripId } = await params

  await requireUser(expensesPath(tripId))

  const changesResult = await getTripChanges(tripId)

  if (!changesResult.ok) {
    if (changesResult.error === TRIP_NOT_FOUND) notFound()
    return <ExpensesUnavailable message={changesResult.error} />
  }

  const result = await loadExpensePageData(tripId)

  if (!result.ok) {
    if (result.error === TRIP_NOT_FOUND) notFound()
    return <ExpensesUnavailable message={result.error} />
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <ExpensesLive
        tripId={tripId}
        tripTitle={result.data.tripTitle}
        initialMembers={result.data.members}
        initialExpenses={result.data.expenses}
        initialCursor={changesResult.data.cursor}
      />
    </div>
  )
}