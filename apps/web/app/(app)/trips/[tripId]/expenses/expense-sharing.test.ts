// @vitest-environment happy-dom
// The expenses page says who shares each expense, with the same rule as the balances (issue #136).
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Expense } from "@/lib/expenses"
import { LIVE_REFRESH_INTERVAL_MS } from "@/lib/live-updates"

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
const SARA = { id: "a", name: "Sara", joinedAt: "2026-12-01T10:00:00Z" }
const OMAR = { id: "b", name: "Omar", joinedAt: "2026-12-01T11:00:00Z" }
const LINA = { id: "c", name: "Lina", joinedAt: "2026-12-05T10:00:00Z" }
const ALI = { id: "d", name: "Ali", joinedAt: "2026-12-06T10:00:00Z" }

const RULE =
  "Each expense is shared equally between the current members who were on the trip when it was recorded, whatever date it shows. Anyone who joined or rejoined later owes nothing for it."
const EXCEPTION = "The exception: if nobody from that time is still on the trip"

type Member = typeof SARA

// An expense Sara paid before Lina and Ali joined.
const DINNER: Expense = {
  id: "dinner",
  tripId: TRIP_ID,
  description: "Dinner",
  amount: 90,
  payerId: SARA.id,
  paidBy: { id: SARA.id, name: SARA.name },
  date: "2026-12-02",
  createdAt: "2026-12-02T19:00:00Z",
}
// An expense from after everyone joined.
const TAXI: Expense = {
  ...DINNER,
  id: "taxi",
  description: "Taxi",
  amount: 40,
  date: "2026-12-07",
  createdAt: "2026-12-07T09:00:00Z",
}

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.useFakeTimers()
  fetchMock = vi.fn()
  vi.stubGlobal("fetch", fetchMock)
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function renderPage(expenses: Expense[], members: Member[]) {
  const initialData = {
    tripTitle: "Weekend trip",
    members,
    expenses,
    ...summarizeExpenses(expenses, members),
  }
  act(() =>
    root.render(
      createElement(ExpensesLive, {
        tripId: TRIP_ID,
        initialData,
        initialCursor: 1,
      })
    )
  )
}

// The lines of an expense in the history: description, payer and date, and who shares it if shown.
function historyLines(description: string): string[] {
  const entry = [...container.querySelectorAll("li")].find(
    (item) => item.querySelector("p")?.textContent === description
  )!
  return [...entry.querySelectorAll("div > p")].map((line) => line.textContent!)
}

function balanceOf(name: string): string {
  const label = [...container.querySelectorAll("dt")].find(
    (term) => term.textContent === name
  )!
  return label.nextElementSibling!.textContent!
}

// Answers the next poll with a new member list, as when someone joins or leaves.
async function pollWithMembers(members: Member[]) {
  fetchMock.mockImplementation(async () =>
    Response.json({ cursor: 2, members })
  )
  await act(() => vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS))
}

describe("who shares an expense", () => {
  it("shows someone who joined later why they owe nothing for it", () => {
    renderPage([DINNER], [SARA, OMAR, LINA])

    expect(container.textContent).toContain(RULE)
    expect(container.textContent).not.toContain(EXCEPTION)
    expect(historyLines("Dinner")).toEqual([
      "Dinner",
      "Paid by Sara · 2026-12-02",
      "Shared only by Sara and Omar",
    ])
    expect(balanceOf("Omar")).toBe("Owes 45.00")
    expect(balanceOf("Lina")).toBe("Settled 0.00")
  })

  it("adds nothing to an expense every current member shares", () => {
    renderPage([TAXI, DINNER], [SARA, OMAR, LINA])

    expect(historyLines("Taxi")).toEqual(["Taxi", "Paid by Sara · 2026-12-07"])
    expect(historyLines("Dinner")).toHaveLength(3)
  })

  it("leaves out someone who has left, even if they paid", () => {
    renderPage([DINNER], [OMAR, LINA])
    expect(historyLines("Dinner").at(-1)).toBe("Shared only by Omar")
    expect(balanceOf("Omar")).toBe("Owes 90.00")
    expect(balanceOf("Sara (left the trip)")).toContain("Owed 90.00")
  })

  it("explains why newer members share an expense once everyone from that time has left", () => {
    renderPage([DINNER], [LINA, ALI])

    expect(container.textContent).toContain(`${RULE} ${EXCEPTION}`)
    expect(historyLines("Dinner")).toHaveLength(2)
    expect(balanceOf("Lina")).toBe("Owes 45.00")
    expect(balanceOf("Ali")).toBe("Owes 45.00")
  })

  it("follows members who join or leave while the page is open", async () => {
    renderPage([DINNER], [SARA, OMAR])
    expect(historyLines("Dinner")).toHaveLength(2)

    await pollWithMembers([SARA, OMAR, LINA])
    expect(historyLines("Dinner").at(-1)).toBe("Shared only by Sara and Omar")
    expect(balanceOf("Lina")).toBe("Settled 0.00")

    await pollWithMembers([SARA, OMAR])
    expect(historyLines("Dinner")).toHaveLength(2)
  })
})
