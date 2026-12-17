import { describe, expect, it } from "vitest"

import {
  describeSharingRule,
  formatAmount,
  formatExpenseSharers,
  formatExpenseSplitHint,
  parseExpenseAmount,
  previewShares,
  totalSpent,
} from "./expense-utils"

describe("expense amount input", () => {
  it.each([
    ["90.00", 90],
    ["10,5", 10.5],
    [" 0,29 ", 0.29],
    ["99999999,99", 99_999_999.99],
    [" 30.5 ", 30.5],
    ["0.01", 0.01],
    ["0.29", 0.29],
    ["0001.20", 1.2],
    ["99999999.99", 99_999_999.99],
  ])("accepts %s without changing cents", (input, amount) => {
    expect(parseExpenseAmount(input)).toEqual({ ok: true, data: amount })
  })

  it.each([
    "0",
    "0.00",
    "0,00",
    "-1",
    "-0.01",
    "100000000",
    "100000000,00",
    "999999999999999999999",
  ])("rejects nonpositive or oversized amounts (%s)", (input) => {
    expect(parseExpenseAmount(input)).toEqual({
      ok: false,
      error: "Enter an amount more than 0, up to 99999999.99.",
    })
  })

  it.each([
    "",
    " ",
    "1.234",
    "1,234",
    "1e2",
    "Infinity",
    "NaN",
    "1,000.00",
    "1.000,00",
    "1,2,3",
    "1,",
    ".5",
    ",5",
    "+1",
    "3abc",
  ])("rejects invalid decimal text (%s)", (input) => {
    expect(parseExpenseAmount(input)).toEqual({
      ok: false,
      error:
        "Enter an amount like 10.50 or 10,50, with up to 2 decimal places and no thousands separators.",
    })
  })

  it("displays two decimals without a currency symbol", () => {
    expect(formatAmount(30)).toBe("30.00")
    expect(formatAmount(0.01)).toBe("0.01")
    expect(formatAmount(3.33)).toBe("3.33")
  })

  it("formats the per-member split hint while ignoring the payer credit line", () => {
    expect(formatExpenseSplitHint("10,5", ["a", "b"])).toBe("5.25 per member.")
    expect(formatExpenseSplitHint("90.00", ["a", "b", "c"])).toBe(
      "30.00 per member."
    )
    expect(formatExpenseSplitHint("10.00", ["a", "b", "c"])).toBe(
      "3.33–3.34 per member. Extra cents follow member order."
    )
    expect(formatExpenseSplitHint("", ["a", "b", "c"])).toBe(
      "Split equally among 3 members, to the nearest cent."
    )
    expect(formatExpenseSplitHint("", ["a"])).toBe(
      "Split equally among 1 member, to the nearest cent."
    )
  })
})

describe("expense preview", () => {
  it("splits a new expense between current members only, with no payer line", () => {
    expect(previewShares(10, ["a", "b", "c"])).toEqual([3.34, 3.33, 3.33])
  })

  it("never shows a negative share", () => {
    expect(previewShares(0.01, ["a", "b"])).toEqual([0.01, 0])
  })
})

describe("who shares an expense", () => {
  const DINNER = { createdAt: "2026-12-02T10:00:00+00:00" }
  const sara = { id: "a", name: "Sara", joinedAt: "2026-12-01T10:00:00+00:00" }
  const omar = { id: "b", name: "Omar", joinedAt: "2026-12-01T10:00:00+00:00" }
  const lina = { id: "c", name: "Lina", joinedAt: "2026-12-01T10:00:00+00:00" }
  const late = { id: "d", name: "Ali", joinedAt: "2026-12-03T10:00:00+00:00" }

  it("names every member who shares it when someone joined later", () => {
    expect(formatExpenseSharers(DINNER, [sara, late])).toBe(
      "Shared only by Sara"
    )
    expect(formatExpenseSharers(DINNER, [sara, omar, late])).toBe(
      "Shared only by Sara and Omar"
    )
    expect(formatExpenseSharers(DINNER, [sara, omar, lina, late])).toBe(
      "Shared only by Sara, Omar and Lina"
    )
  })

  it("says nothing when every current member shares it", () => {
    expect(formatExpenseSharers(DINNER, [sara, omar])).toBeNull()
    // Nobody from that time is left, so the newer members share it.
    expect(formatExpenseSharers(DINNER, [late])).toBeNull()
    expect(formatExpenseSharers(DINNER, [])).toBeNull()
  })

  it("explains the exception only when the trip has such an expense", () => {
    const rule = describeSharingRule([], [sara])
    expect(rule).toBe(
      "Each expense is shared equally between the current members who were on the trip when it was recorded, whatever date it shows. Anyone who joined or rejoined later owes nothing for it."
    )
    expect(describeSharingRule([DINNER], [sara, late])).toBe(rule)
    expect(describeSharingRule([DINNER], [])).toBe(rule)

    const later = { createdAt: "2026-12-04T10:00:00+00:00" }
    expect(describeSharingRule([later, DINNER], [late])).toBe(
      `${rule} The exception: if nobody from that time is still on the trip, all current members share the expense.`
    )
  })
})

describe("total spent", () => {
  it("adds whole cents, so decimals do not drift", () => {
    expect(totalSpent([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3)
    expect(totalSpent([{ amount: 60.1 }, { amount: 39.9 }])).toBe(100)
  })

  it("is 0 without expenses", () => {
    expect(totalSpent([])).toBe(0)
  })
})
