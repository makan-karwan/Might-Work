import {
  computeBalances,
  settleUp,
  type Balance,
  type Settlement,
} from "@/lib/balances"
import { listExpenses, type Expense } from "@/lib/expenses"
import { sortMembersForDisplay } from "@/lib/live-updates"
import { failure, success, type Result } from "@/lib/result"
import { getTrip } from "@/lib/trips"

export type ExpenseSummary = {
  balances: Balance[]
  settlements: Settlement[]
  hasFormerPayer: boolean
}

export type ExpensePageData = {
  tripTitle: string
  members: { id: string; name: string }[]
  expenses: Expense[]
  balances: Balance[]
  settlements: Settlement[]
  hasFormerPayer: boolean
}

// Computes balances, suggested payments and whether any payer is not a current member.
export function summarizeExpenses(
  expenses: readonly Expense[],
  members: readonly { id: string; name: string }[]
): ExpenseSummary {
  const memberIds = members.map((member) => member.id)
  const balances = computeBalances(
    expenses.map((expense) => ({
      amount: expense.amount,
      payerId: expense.paidBy?.id ?? null,
    })),
    memberIds
  )

  return {
    balances,
    settlements: settleUp(balances),
    hasFormerPayer: expenses.some(
      (expense) => !expense.paidBy || !memberIds.includes(expense.paidBy.id)
    ),
  }
}

// Read by the server page; existing APIs enforce session and trip membership rules.
export async function loadExpensePageData(
  tripId: string
): Promise<Result<ExpensePageData>> {
  try {
    const tripResult = await getTrip(tripId)
    if (!tripResult.ok) return tripResult

    const expensesResult = await listExpenses(tripId)
    if (!expensesResult.ok) return expensesResult

    const trip = tripResult.data
    const expenses = expensesResult.data
    // Stable ties keep cent allocation consistent. Emails never enter the page data.
    const members = sortMembersForDisplay(trip.members)

    return success({
      tripTitle: trip.title || `${trip.city}, ${trip.country}`,
      members,
      expenses,
      ...summarizeExpenses(expenses, members),
    })
  } catch {
    return failure(
      "Could not load expenses. Please reload the page to try again."
    )
  }
}
