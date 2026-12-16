import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

import { BackLink } from "@/components/back-link"
import { TripNav } from "@/components/trip/trip-nav"
import { expensesPath, MY_TRIPS_PATH } from "@/lib/paths"
import { requireUser } from "@/lib/session"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"

import { ExpenseForm } from "./expense-form"
import { loadExpensePageData } from "./expense-page-data"
import { formatAmount } from "./expense-utils"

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
  const result = await loadExpensePageData(tripId)
  if (!result.ok) {
    if (result.error === TRIP_NOT_FOUND) notFound()
    return <ExpensesError message={result.error} />
  }

  const {
    tripTitle,
    members,
    formerMembers,
    expenses,
    balances,
    settlements,
    hasFormerPayer,
  } = result.data
  const memberNames = new Map(
    [...members, ...formerMembers].map((member) => [member.id, member.name])
  )

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <div className="space-y-6">
        <header className="space-y-1">
          <p className="text-sm text-muted-foreground">{tripTitle}</p>
          <h1 className="text-3xl font-semibold">Expenses</h1>
          <p className="text-sm text-muted-foreground">
            Shared equally between the trip&apos;s current members.
          </p>
        </header>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Record an expense</h2>
              </CardTitle>
              <CardDescription>
                Add a payment made for the group.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {members.length > 0 ? (
                <ExpenseForm tripId={tripId} members={members} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  No current members are available to split expenses.
                </p>
              )}
            </CardContent>
          </Card>

          <div className="min-w-0 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>Who owes whom</h2>
                </CardTitle>
                <CardDescription>
                  Based on all recorded expenses for this trip.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {hasFormerPayer && (
                  <Alert>
                    <AlertDescription>
                      Some expenses were paid by people who are no longer on the
                      trip. Their lines below show what they are owed, but
                      paying them back happens outside the app, so the suggested
                      payments leave them out.
                    </AlertDescription>
                  </Alert>
                )}
                {settlements.length > 0 ? (
                  <ul className="space-y-2 text-sm">
                    {settlements.map((payment) => (
                      <li
                        key={`${payment.from}-${payment.to}`}
                        className="break-words"
                      >
                        {memberNames.get(payment.from)} owes{" "}
                        {memberNames.get(payment.to)}{" "}
                        <strong className="tabular-nums">
                          {formatAmount(payment.amount)}
                        </strong>
                        .
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {hasFormerPayer
                      ? "Current members are settled up with each other."
                      : expenses.length === 0
                        ? "No balances yet. Record the first expense to see who owes whom."
                        : "Everyone is settled up."}
                  </p>
                )}
                {balances.length > 0 && (
                  <dl className="divide-y border-t">
                    {balances.map(({ userId, balance }) => (
                      <div
                        key={userId}
                        className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-sm"
                      >
                        <dt className="min-w-0 break-words">
                          {memberNames.get(userId)}
                        </dt>
                        <dd className="tabular-nums">
                          {balance > 0
                            ? "Is owed"
                            : balance < 0
                              ? "Owes"
                              : "Settled"}{" "}
                          {formatAmount(Math.abs(balance))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>Expense history</h2>
                </CardTitle>
                <CardDescription>Newest dates first.</CardDescription>
              </CardHeader>
              <CardContent>
                {expenses.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No expenses recorded yet.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {expenses.map((expense) => (
                      <li
                        key={expense.id}
                        className="flex flex-wrap justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 space-y-1">
                          <p className="font-medium break-words">
                            {expense.description}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            Paid by{" "}
                            {expense.paidBy?.name ??
                              (expense.payerId
                                ? "Former member"
                                : "Deleted member")}{" "}
                            ·{" "}
                            <time dateTime={expense.date}>{expense.date}</time>
                          </p>
                        </div>
                        <p className="shrink-0 tabular-nums">
                          {formatAmount(expense.amount)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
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
