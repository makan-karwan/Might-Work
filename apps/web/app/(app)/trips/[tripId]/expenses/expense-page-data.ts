import {
  computeBalances,
  DELETED_ACCOUNT,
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
  // Names for the balances of people who paid for the group but are no longer on the trip.
  formerMembers: { id: string; name: string }[]
  hasFormerPayer: boolean
}

export type ExpensePageData = ExpenseSummary & {
  tripTitle: string
  members: { id: string; name: string; joinedAt: string }[]
  expenses: Expense[]
}

// Computes balances, suggested payments and the lines of payers who are no longer members. The
// page and its live updates both call this, so former lines survive every refresh.
export function summarizeExpenses(
  expenses: readonly Expense[],
  members: readonly { id: string; name: string; joinedAt: string }[]
): ExpenseSummary {
  const balances = computeBalances(
    expenses.map((expense) => ({
      amount: expense.amount,
      payerId: expense.payerId,
      createdAt: expense.createdAt,
    })),
    members.map((member) => ({ id: member.id, joinedAt: member.joinedAt }))
  )

  const payerNames = new Map(
    expenses.flatMap((expense) =>
      expense.paidBy ? [[expense.paidBy.id, expense.paidBy.name] as const] : []
    )
  )
  const formerMembers = balances
    .filter((entry) => entry.former)
    .map(({ userId: id }) => ({
      id,
      name:
        id === DELETED_ACCOUNT
          ? "Deleted account"
          : payerNames.has(id)
            ? `${payerNames.get(id)} (left the trip)`
            : // Someone who left and shares no other trip with the viewer.
              "Former member",
    }))

  return {
    balances,
    settlements: settleUp(balances),
    formerMembers,
    hasFormerPayer: formerMembers.length > 0,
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
