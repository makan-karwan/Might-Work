"use client"

// Live-updating trip expenses view with 5-second polling and separated former-member balances (#99).

import { useState } from "react"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

import { LiveActivityBar } from "@/components/trip/live-activity-bar"
import { useTripLiveUpdates } from "@/hooks/use-trip-live-updates"
import { sortMembersForDisplay, upsertExpenseInList } from "@/lib/live-updates"

import { ExpenseForm } from "./expense-form"
import { ExpenseList } from "./expense-list"
import { summarizeExpenses, type ExpensePageData } from "./expense-page-data"
import { describeSharingRule, formatAmount } from "./expense-utils"
import { SettlementList } from "./settlement-list"

type Props = {
  tripId: string
  initialData: ExpensePageData
  initialCursor?: number
}

// Keeps expenses, members and derived balances synced in place without losing unsaved form input.
export function ExpensesLive({ tripId, initialData, initialCursor }: Props) {
  const [members, setMembers] = useState(initialData.members)
  const [expenses, setExpenses] = useState(initialData.expenses)

  // Recompute balances and settlements during render so they never drift from expenses or members.
  const { formerMembers, balances, settlements, hasFormerPayer } =
    summarizeExpenses(expenses, members)
  const memberNames = new Map(members.map((member) => [member.id, member.name]))
  const formerMemberNames = new Map(
    formerMembers.map((member) => [member.id, member.name])
  )
  const currentBalances = balances.filter((entry) => !entry.former)
  const formerBalances = balances.filter((entry) => entry.former)

  const { connectionState, recentLog, clearRecentLog, applyLocalChange } =
    useTripLiveUpdates({
      tripId,
      initialCursor,
      onChanges: (changes) => {
        if (changes.expenses) {
          setExpenses(changes.expenses)
        }
        if (changes.members) {
          setMembers(sortMembersForDisplay(changes.members))
        }
      },
    })

  return (
    <div className="space-y-6">
      <LiveActivityBar
        connectionState={connectionState}
        recentLog={recentLog}
        onClearLog={clearRecentLog}
      />

      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">{initialData.tripTitle}</p>
        <h1 className="text-3xl font-semibold">Expenses</h1>
        <p className="text-sm text-muted-foreground">
          {describeSharingRule(expenses, members)}
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Record an expense</h2>
            </CardTitle>
            <CardDescription>Add a payment made for the group.</CardDescription>
          </CardHeader>
          <CardContent>
            {members.length > 0 ? (
              <ExpenseForm
                tripId={tripId}
                members={members}
                onExpenseRecorded={(saved) =>
                  applyLocalChange(expenses, setExpenses, (current) =>
                    upsertExpenseInList(current, saved)
                  )
                }
              />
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
                    trip. Their lines under &ldquo;No longer on the trip&rdquo;
                    show what they are owed, but paying them back happens
                    outside the app, so the suggested payments leave them out.
                  </AlertDescription>
                </Alert>
              )}
              <SettlementList
                settlements={settlements}
                members={members}
                hasExpenses={expenses.length > 0}
                hasFormerPayer={hasFormerPayer}
              />
              {currentBalances.length > 0 && (
                <dl className="divide-y border-t">
                  {currentBalances.map(({ userId, balance }) => (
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
              {formerBalances.length > 0 && (
                <section
                  aria-labelledby="former-members-heading"
                  className="space-y-2 border-t border-dashed pt-4 text-muted-foreground"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3
                      id="former-members-heading"
                      className="text-xs font-semibold tracking-wider uppercase"
                    >
                      No longer on the trip
                    </h3>
                    <span className="text-xs">Information only</span>
                  </div>
                  <dl className="divide-y divide-border/60">
                    {formerBalances.map(({ userId, balance }) => (
                      <div
                        key={userId}
                        className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5 text-sm"
                      >
                        <dt className="min-w-0 break-words">
                          {formerMemberNames.get(userId)}
                        </dt>
                        <dd className="tabular-nums">
                          Owed {formatAmount(Math.abs(balance))} · settled
                          outside the app
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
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
                <ExpenseList expenses={expenses} members={members} />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
