// @vitest-environment happy-dom
import { createElement } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { recordExpense, type Expense } from "@/lib/expenses"
import { success } from "@/lib/result"
import { fill, renderLivePage, submitForm } from "@/lib/testing/live-page"

import { summarizeExpenses } from "./expense-page-data"
import { ExpensesLive } from "./expenses-live"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))
vi.mock("@/lib/trips", () => ({ getTrip: vi.fn() }))
vi.mock("@/lib/expenses", () => ({
  listExpenses: vi.fn(),
  recordExpense: vi.fn(),
}))

const TRIP_ID = "10000000-0000-0000-0000-000000000001"
const MEMBERS = [{ id: "a", name: "Alice", joinedAt: "2026-12-01T09:00:00Z" }]
const TAXI: Expense = {
  id: "taxi",
  tripId: TRIP_ID,
  description: "Taxi",
  amount: 12,
  payerId: "a",
  paidBy: { id: "a", name: "Alice" },
  date: "2026-12-10",
  createdAt: "2026-12-10T10:00:00Z",
}
const TICKETS: Expense = { ...TAXI, id: "tickets", description: "Tickets" }

let page: Awaited<ReturnType<typeof renderLivePage>>

beforeEach(async () => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  page = await renderLivePage(
    createElement(ExpensesLive, {
      tripId: TRIP_ID,
      initialData: {
        tripTitle: "Paris",
        members: MEMBERS,
        expenses: [],
        ...summarizeExpenses([], MEMBERS),
      },
      initialCursor: 7,
    })
  )
})

afterEach(async () => {
  await page.unmount()
  vi.useRealTimers()
})

describe("ExpensesLive (#119)", () => {
  it("keeps a recorded expense when an older poll does not have it yet", async () => {
    vi.mocked(recordExpense).mockResolvedValue(success(TAXI))
    await fill("expense-description", "Taxi")
    await fill("expense-amount", "12")
    await page.startPoll()
    await submitForm()
    expect(recordExpense).toHaveBeenCalledOnce()
    expect(page.text()).toContain("Taxi")

    // Read before the taxi was saved, with tickets that another member just paid for.
    await page.answerPoll({ cursor: 8, seen: [8], expenses: [TICKETS] })
    expect(page.text()).toContain("Taxi")
    expect(page.text()).not.toContain("Tickets")

    // The page asks again at once, so the tickets are not lost.
    const [first, second] = page.pollUrls()
    expect(second).toBe(first)
    await page.answerPoll({
      cursor: 9,
      seen: [8, 9],
      expenses: [TICKETS, TAXI],
    })
    expect(page.text()).toContain("Taxi")
    expect(page.text()).toContain("Tickets")
  })
})
