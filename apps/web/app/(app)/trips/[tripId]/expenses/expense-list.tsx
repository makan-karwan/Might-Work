import type { Expense } from "@/lib/expenses"

import { formatAmount, formatExpenseSharers } from "./expense-utils"

type Member = { id: string; name: string; joinedAt: string }

// Expenses in the order given: what each was for, who paid, when, who shares it and how much it was.
// Shown on the Expenses page and, for the latest few, on the trip overview. <bdi> keeps a Kurdish or
// Arabic name from turning around the date after it.
export function ExpenseList({
  expenses,
  members,
}: {
  expenses: readonly Expense[]
  members: readonly Member[]
}) {
  return (
    <ul className="divide-y">
      {expenses.map((expense) => (
        <li
          key={expense.id}
          className="flex flex-wrap justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-medium break-words">{expense.description}</p>
            <p className="text-sm break-words text-muted-foreground">
              Paid by <bdi>{payerName(expense)}</bdi> ·{" "}
              <time dateTime={expense.date} className="whitespace-nowrap">
                {expense.date}
              </time>
            </p>
            <ExpenseSharers expense={expense} members={members} />
          </div>
          <p className="shrink-0 tabular-nums">
            {formatAmount(expense.amount)}
          </p>
        </li>
      ))}
    </ul>
  )
}

// The payer's name, or what is known about a payer whose profile can no longer be read.
function payerName(expense: Expense): string {
  if (expense.paidBy) return expense.paidBy.name
  return expense.payerId ? "Former member" : "Deleted member"
}

// The line under an expense that only some of the current members share; nothing when all of them do.
function ExpenseSharers({
  expense,
  members,
}: {
  expense: Expense
  members: readonly Member[]
}) {
  const sharers = formatExpenseSharers(expense, members)
  if (!sharers) return null

  return <p className="text-sm break-words text-muted-foreground">{sharers}</p>
}
