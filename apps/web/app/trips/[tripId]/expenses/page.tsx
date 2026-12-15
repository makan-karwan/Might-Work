import { Alert, AlertDescription } from "@workspace/ui/components/alert"

import { ExpensesLive } from "./expenses-live"
import { loadExpensePageData } from "./expense-page-data"

export default async function ExpensesPage({
  params,
}: {
  params: Promise<{ tripId: string }>
}) {
  const { tripId } = await params
  const result = await loadExpensePageData(tripId)

  if (!result.ok) {
    return (
      <main className="mx-auto max-w-xl space-y-4 p-6">
        <h1 className="text-2xl font-semibold">Expenses unavailable</h1>
        <Alert variant="destructive">
          <AlertDescription>{result.error}</AlertDescription>
        </Alert>
      </main>
    )
  }

  return (
    <ExpensesLive
      tripId={tripId}
      tripTitle={result.data.tripTitle}
      initialMembers={result.data.members}
      initialExpenses={result.data.expenses}
    />
  )
}