import { listExpenses, type Expense } from "@/lib/expenses"
import { failure, success, type Result } from "@/lib/result"
import { getTrip } from "@/lib/trips"

type ExpensePageData = {
  tripTitle: string
  members: { id: string; name: string }[]
  expenses: Expense[]
}

export async function loadExpensePageData(
  tripId: string
): Promise<Result<ExpensePageData>> {
  try {
    const tripResult = await getTrip(tripId)
    if (!tripResult.ok) return tripResult

    const expensesResult = await listExpenses(tripId)
    if (!expensesResult.ok) return expensesResult

    const trip = tripResult.data

    const members = [...trip.members]
      .sort(
        (a, b) =>
          a.joinedAt.localeCompare(b.joinedAt) || a.id.localeCompare(b.id)
      )
      .map(({ id, name }) => ({ id, name }))

    return success({
      tripTitle: trip.title || `${trip.city}, ${trip.country}`,
      members,
      expenses: expensesResult.data,
    })
  } catch {
    return failure(
      "Could not load expenses. Please reload the page to try again."
    )
  }
}
