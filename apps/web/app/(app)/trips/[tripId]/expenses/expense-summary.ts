import {
  computeBalances,
  settleUp,
  type Balance,
  type Settlement,
} from "@/lib/balances"
import type { Expense } from "@/lib/expenses"

type Member = {
  id: string
  name: string
}

export type ExpenseSummary = {
  balances: Balance[]
  settlements: Settlement[]
  hasFormerPayer: boolean
}

export function getExpenseSummary(
  expenses: Expense[],
  members: Member[]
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
      (expense) =>
        !expense.paidBy || !memberIds.includes(expense.paidBy.id)
    ),
  }
}