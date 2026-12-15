import { Alert, AlertDescription } from "@workspace/ui/components/alert"

import { getTripChanges } from "@/lib/trip-changes"

import { ExpensesLive } from "./expenses-live"
import { loadExpensePageData } from "./expense-page-data"

function ExpensesUnavailable({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Expenses unavailable</h1>
      <Alert variant="destructive">
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    </main>
  )
}

export default async function ExpensesPage({
  params,
}: {
  params: Promise<{ tripId: string }>
}) {
  const { tripId } = await params

  const changesResult = await getTripChanges(tripId)

  if (!changesResult.ok) {
    return <ExpensesUnavailable message={changesResult.error} />
  }

  const result = await loadExpensePageData(tripId)

  if (!result.ok) {
    return <ExpensesUnavailable message={result.error} />
  }

  return (
    <ExpensesLive
      tripId={tripId}
      tripTitle={result.data.tripTitle}
      initialMembers={result.data.members}
      initialExpenses={result.data.expenses}
      initialCursor={changesResult.data.cursor}
    />
  )
}
