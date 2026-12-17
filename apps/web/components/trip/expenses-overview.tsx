import Link from "next/link"
import { CircleAlertIcon } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

import { ExpenseList } from "@/app/(app)/trips/[tripId]/expenses/expense-list"
import { summarizeExpenses } from "@/app/(app)/trips/[tripId]/expenses/expense-page-data"
import {
  formatAmount,
  totalSpent,
} from "@/app/(app)/trips/[tripId]/expenses/expense-utils"
import { SettlementList } from "@/app/(app)/trips/[tripId]/expenses/settlement-list"
import type { Expense } from "@/lib/expenses"
import { sortMembersForDisplay } from "@/lib/live-updates"
import { expensesPath } from "@/lib/paths"
import type { Result } from "@/lib/result"
import { countLabel } from "@/lib/trip-display"
import type { TripDetails } from "@/lib/trips"

// Show only the latest few here; the Expenses page lists them all.
const MAX_LATEST_EXPENSES = 3

type Props = {
  trip: TripDetails
  expenses: Result<Expense[]>
}

// The trip's expenses at a glance on the overview: the total, who owes whom (US-18) and the latest
// few. Expenses are recorded on the Expenses page (US-17), which the button opens.
export function ExpensesOverview({ trip, expenses }: Props) {
  const isEmpty = expenses.ok && expenses.data.length === 0

  return (
    <section
      aria-labelledby="overview-expenses-heading"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="overview-expenses-heading"
          className="font-heading text-xl font-semibold tracking-wider uppercase"
        >
          Expenses
        </h2>
        <Button asChild size="xs" variant="outline">
          <Link href={expensesPath(trip.id)}>
            {isEmpty ? "Record an expense" : "Open all expenses"}
          </Link>
        </Button>
      </div>
      {expenses.ok ? (
        <ExpensesAtAGlance trip={trip} expenses={expenses.data} />
      ) : (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Expenses could not be loaded</AlertTitle>
          <AlertDescription>{expenses.error}</AlertDescription>
        </Alert>
      )}
    </section>
  )
}

// The two cards, or a short text while nothing has been recorded.
function ExpensesAtAGlance({
  trip,
  expenses,
}: {
  trip: TripDetails
  expenses: Expense[]
}) {
  if (expenses.length === 0) {
    return (
      <p className="border border-dashed border-border bg-muted/20 px-4 py-4 text-sm text-muted-foreground">
        No expenses yet. Record what someone paid for the group to see who owes
        whom.
      </p>
    )
  }

  // The same members and balances as on the Expenses page, so the two always agree.
  const members = sortMembersForDisplay(trip.members)
  const { settlements, hasFormerPayer } = summarizeExpenses(expenses, members)
  const latest = expenses.slice(0, MAX_LATEST_EXPENSES)

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card size="sm">
        <CardHeader>
          <CardTitle>
            <h3>Who owes whom</h3>
          </CardTitle>
          <CardDescription>
            Total spent:{" "}
            <strong className="text-foreground tabular-nums">
              {formatAmount(totalSpent(expenses))}
            </strong>{" "}
            in {countLabel(expenses.length, "expense")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <SettlementList
            settlements={settlements}
            members={members}
            hasExpenses
            hasFormerPayer={hasFormerPayer}
          />
          {hasFormerPayer && (
            <p className="text-xs text-muted-foreground">
              What is owed to people who are no longer on the trip is listed on
              the Expenses page.
            </p>
          )}
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle>
            <h3>Latest expenses</h3>
          </CardTitle>
          <CardDescription>Newest dates first.</CardDescription>
        </CardHeader>
        <CardContent>
          <ExpenseList expenses={latest} members={members} />
        </CardContent>
      </Card>
    </div>
  )
}
