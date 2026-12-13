import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

import { ExpenseForm } from "./expense-form"
import { loadExpensePageData } from "./expense-page-data"
import { formatAmount } from "./expense-utils"

export default async function ExpensesPage({
  params,
}: {
  params: Promise<{ tripId: string }>
}) {
  const { tripId } = await params
  const result = await loadExpensePageData(tripId)
  if (!result.ok) return <ExpensesError message={result.error} />

  const {
    tripTitle,
    members,
    expenses,
    balances,
    settlements,
    hasFormerPayer,
  } = result.data
  const memberNames = new Map(members.map((member) => [member.id, member.name]))

  return (
    <main className="min-h-svh bg-muted/40 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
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
                      An expense was paid by a former or deleted member. These
                      balances and suggested payments may be incomplete.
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
                      ? "No payments can be suggested for these balances."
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
                            Paid by {expense.paidBy?.name ?? "Deleted member"} ·{" "}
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
    </main>
  )
}

function ExpensesError({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Expenses unavailable</h1>
      <Alert variant="destructive">
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    </main>
  )
}
