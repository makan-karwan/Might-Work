import { describe, expect, it } from "vitest"

import type { Expense } from "@/lib/expenses"

import { getExpenseSummary } from "./expense-summary"

const MEMBERS = [
  { id: "a", name: "A" },
  { id: "b", name: "B" },
  { id: "c", name: "C" },
]

const DINNER: Expense = {
  id: "dinner",
  tripId: "trip-1",
  description: "Dinner",
  amount: 90,
  paidBy: { id: "a", name: "A" },
  date: "2026-12-20",
  createdAt: "2026-12-20T19:00:00Z",
}

const CENTS_PER_UNIT = 100

describe("expense summary", () => {
  it("calculates balances and settlements correctly", () => {
    const summary = getExpenseSummary([DINNER], MEMBERS)

    expect(summary.settlements).toEqual([
      { from: "b", to: "a", amount: 30 },
      { from: "c", to: "a", amount: 30 },
    ])

    expect(summary.balances).toEqual([
      { userId: "a", balance: 60 },
      { userId: "b", balance: -30 },
      { userId: "c", balance: -30 },
    ])

    expect(summary.hasFormerPayer).toBe(false)
  })

  it("updates calculations when another expense is added", () => {
    const taxi: Expense = {
      ...DINNER,
      id: "taxi",
      amount: 30,
      paidBy: { id: "b", name: "B" },
    }

    const summary = getExpenseSummary([taxi, DINNER], MEMBERS)

    expect(summary.settlements).toEqual([
      { from: "c", to: "a", amount: 40 },
      { from: "b", to: "a", amount: 10 },
    ])
  })

  it("allocates indivisible cents consistently", () => {
    const summary = getExpenseSummary(
      [{ ...DINNER, amount: 10, paidBy: { id: "c", name: "C" } }],
      MEMBERS
    )

    expect(summary.settlements).toEqual([
      { from: "a", to: "c", amount: 3.34 },
      { from: "b", to: "c", amount: 3.33 },
    ])

    expect(summary.balances).toEqual([
      { userId: "a", balance: -3.34 },
      { userId: "b", balance: -3.33 },
      { userId: "c", balance: 6.67 },
    ])

    expect(
      summary.balances.reduce(
        (total, entry) =>
          total + Math.round(entry.balance * CENTS_PER_UNIT),
        0
      )
    ).toBe(0)
  })

  it("returns zero balances when there are no expenses", () => {
    const summary = getExpenseSummary([], MEMBERS)

    expect(summary.settlements).toEqual([])
    expect(summary.balances).toEqual([
      { userId: "a", balance: 0 },
      { userId: "b", balance: 0 },
      { userId: "c", balance: 0 },
    ])
    expect(summary.hasFormerPayer).toBe(false)
  })

  it("detects missing and former payers", () => {
    for (const paidBy of [
      null,
      { id: "former", name: "Former member" },
    ]) {
      const summary = getExpenseSummary(
        [{ ...DINNER, paidBy }],
        MEMBERS
      )

      expect(summary.hasFormerPayer).toBe(true)
      expect(summary.settlements).toEqual([])
    }
  })
})