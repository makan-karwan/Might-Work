"use client"

import { useEffect, useMemo, useState } from "react"

import { computeBalances, settleUp } from "@/lib/balances"
import type { ChangeLogEntry } from "@/lib/change-log"
import type { Expense } from "@/lib/expenses"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

import { ExpenseForm } from "./expense-form"
import { formatAmount } from "./expense-utils"

type Member = {
  id: string
  name: string
}

type Props = {
  tripId: string
  tripTitle: string
  initialMembers: Member[]
  initialExpenses: Expense[]
}

type ChangesResponse = {
  cursor: number
  expenses?: Expense[]
  members?: Member[]
  log?: ChangeLogEntry[]
  error?: string
}

export function ExpensesLive({
  tripId,
  tripTitle,
  initialMembers,
  initialExpenses,
}: Props) {
  const [members, setMembers] = useState(initialMembers)
  const [expenses, setExpenses] = useState(initialExpenses)
  const [activity, setActivity] = useState<ChangeLogEntry[]>([])
  const [connectionError, setConnectionError] = useState("")

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let cursor: number | null = null

    const endpoint = `/api/trips/${tripId}/changes`

    function scheduleNextCheck(callback: () => void) {
      if (stopped) return

      if (timer) clearTimeout(timer)
      timer = setTimeout(callback, 5000)
    }

    async function initialize() {
      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
        })

        if (!response.ok) {
          if (response.status === 401 || response.status === 404) {
            setConnectionError(
              "You no longer have access to this trip. Please reload the page."
            )
            stopped = true
            return
          }

          throw new Error("Could not initialize live updates.")
        }

        const data: ChangesResponse = await response.json()

        if (!Number.isSafeInteger(data.cursor)) {
          throw new Error("Invalid changes cursor.")
        }

        if (stopped) return

        cursor = data.cursor
        setConnectionError("")
        scheduleNextCheck(checkForChanges)
      } catch {
        if (!stopped) {
          setConnectionError(
            "Live updates are temporarily unavailable. Retrying..."
          )
          scheduleNextCheck(initialize)
        }
      }
    }

    async function checkForChanges() {
      if (stopped || cursor === null) return

      try {
        const response = await fetch(
          `${endpoint}?after=${cursor}`,
          { cache: "no-store" }
        )

        if (!response.ok) {
          if (response.status === 401 || response.status === 404) {
            setConnectionError(
              "You no longer have access to this trip. Please reload the page."
            )
            stopped = true
            return
          }

          throw new Error("Could not check for trip changes.")
        }

        const data: ChangesResponse = await response.json()

        if (stopped) return

        if (!Number.isSafeInteger(data.cursor)) {
          throw new Error("Invalid changes cursor.")
        }

        cursor = data.cursor

        if (data.expenses !== undefined) {
          setExpenses(data.expenses)
        }

        if (data.members !== undefined) {
          setMembers(data.members)
        }

        if (data.log && data.log.length > 0) {
          setActivity((current) => {
            const existingIds = new Set(current.map((entry) => entry.id))
            const newEntries = data.log!.filter(
              (entry) => !existingIds.has(entry.id)
            )

            return [...newEntries, ...current].slice(0, 30)
          })
        }

        setConnectionError("")
      } catch {
        if (!stopped) {
          setConnectionError(
            "Live updates are temporarily unavailable. Retrying..."
          )
        }
      }

      scheduleNextCheck(checkForChanges)
    }

    initialize()

    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
    }
  }, [tripId])

  const memberNames = useMemo(
    () => new Map(members.map((member) => [member.id, member.name])),
    [members]
  )

  const memberIds = useMemo(
    () => members.map((member) => member.id),
    [members]
  )

  const balances = useMemo(
    () =>
      computeBalances(
        expenses.map((expense) => ({
          amount: expense.amount,
          payerId: expense.paidBy?.id ?? null,
        })),
        memberIds
      ),
    [expenses, memberIds]
  )

  const settlements = useMemo(
    () => settleUp(balances),
    [balances]
  )

  const hasFormerPayer = expenses.some(
    (expense) =>
      !expense.paidBy || !memberIds.includes(expense.paidBy.id)
  )

  return (
    <main className="min-h-svh bg-muted/40 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="space-y-1">
          <p className="text-sm text-muted-foreground">{tripTitle}</p>
          <h1 className="text-3xl font-semibold">Expenses</h1>
          <p className="text-sm text-muted-foreground">
            Shared equally between the trip&apos;s current members.
          </p>
          <p className="text-xs text-muted-foreground" role="status">
            {connectionError || "Live updates enabled · Checking every 5 seconds"}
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
                            Paid by {expense.paidBy?.name ?? "Deleted member"}{" "}
                            · <time dateTime={expense.date}>{expense.date}</time>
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

            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>New activity</h2>
                </CardTitle>
                <CardDescription>
                  Changes made by trip members while this page is open.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {activity.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No new activity yet.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {activity.map((entry) => (
                      <li key={entry.id} className="space-y-1 py-3 first:pt-0">
                        <p className="text-sm">
                          <span className="font-medium">
                            {entry.userName ?? "A former member"}
                          </span>{" "}
                          {entry.summary}
                        </p>
                        <time
                          dateTime={entry.createdAt}
                          className="text-xs text-muted-foreground"
                        >
                          {new Date(entry.createdAt).toLocaleString()}
                        </time>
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