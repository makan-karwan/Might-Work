import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { listExpenses, type Expense } from "@/lib/expenses"
import { getTrip, type TripDetails } from "@/lib/trips"

import {
  loadExpensePageData,
  summarizeExpenses,
  type ExpensePageData,
} from "./expense-page-data"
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
const JOINED_AT = "2026-12-01T12:00:00Z"
const CENTS_PER_UNIT = 100
const TRIP: TripDetails = {
  id: TRIP_ID,
  title: "Weekend trip",
  city: "Erbil",
  country: "Iraq",
  imageUrl: null,
  imageCredit: null,
  imageSourceUrl: null,
  startDate: "2026-12-20",
  endDate: "2026-12-21",
  status: "planning",
  organizerId: "a",
  memberCount: 3,
  itemCount: 0,
  // Deliberately unsorted with tied timestamps to exercise stable cent allocation.
  members: ["c", "a", "b"].map((id) => ({
    id,
    name: id.toUpperCase(),
    email: `${id}@example.test`,
    role: id === "a" ? "organizer" : "member",
    joinedAt: JOINED_AT,
  })),
}
const DINNER: Expense = {
  id: "dinner",
  tripId: TRIP_ID,
  description: "Dinner",
  amount: 90,
  payerId: "a",
  paidBy: { id: "a", name: "A" },
  date: "2026-12-20",
  createdAt: "2026-12-20T19:00:00Z",
}

async function loadPage() {
  const result = await loadExpensePageData(TRIP_ID)
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(result.error)
  return result.data
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getTrip).mockResolvedValue({ ok: true, data: TRIP })
  vi.mocked(listExpenses).mockResolvedValue({ ok: true, data: [DINNER] })
})

describe("trip expenses page data", () => {
  it("splits a 90.00 payment three ways and suggests who owes the payer", async () => {
    const data = await loadPage()

    expect(getTrip).toHaveBeenCalledWith(TRIP_ID)
    expect(listExpenses).toHaveBeenCalledWith(TRIP_ID)
    expect(data.tripTitle).toBe("Weekend trip")
    expect(data.settlements).toEqual([
      { from: "b", to: "a", amount: 30 },
      { from: "c", to: "a", amount: 30 },
    ])
    expect(data.balances).toEqual([
      { userId: "a", balance: 60 },
      { userId: "b", balance: -30 },
      { userId: "c", balance: -30 },
    ])
    expect(data.expenses).toEqual([DINNER])
  })

  it("returns only member ids, names and join times in stable order", async () => {
    const data = await loadPage()

    expect(data.members).toEqual([
      { id: "a", name: "A", joinedAt: JOINED_AT },
      { id: "b", name: "B", joinedAt: JOINED_AT },
      { id: "c", name: "C", joinedAt: JOINED_AT },
    ])
    expect(JSON.stringify(data)).not.toContain("@example.test")
  })

  it("includes newly recorded expenses when the route refreshes", async () => {
    await loadPage()
    const taxi: Expense = {
      ...DINNER,
      id: "taxi",
      description: "Taxi",
      amount: 30,
      payerId: "b",
      paidBy: { id: "b", name: "B" },
      date: "2026-12-21",
    }
    vi.mocked(listExpenses).mockResolvedValue({
      ok: true,
      data: [taxi, DINNER],
    })

    const data = await loadPage()

    expect(data.settlements).toEqual([
      { from: "c", to: "a", amount: 40 },
      { from: "b", to: "a", amount: 10 },
    ])
    expect(data.expenses).toEqual([taxi, DINNER])
  })

  it("allocates indivisible cents consistently and keeps current-member balances zero-sum", async () => {
    vi.mocked(listExpenses).mockResolvedValue({
      ok: true,
      data: [
        {
          ...DINNER,
          amount: 10,
          payerId: "c",
          paidBy: { id: "c", name: "C" },
        },
      ],
    })

    const data = await loadPage()

    expect(data.settlements).toEqual([
      { from: "a", to: "c", amount: 3.34 },
      { from: "b", to: "c", amount: 3.33 },
    ])
    expect(data.balances).toEqual([
      { userId: "a", balance: -3.34 },
      { userId: "b", balance: -3.33 },
      { userId: "c", balance: 6.67 },
    ])
    expect(
      data.balances.reduce(
        (total, entry) => total + Math.round(entry.balance * CENTS_PER_UNIT),
        0
      )
    ).toBe(0)
  })

  it("returns empty history and zero balances when no expenses exist", async () => {
    vi.mocked(listExpenses).mockResolvedValue({ ok: true, data: [] })

    const data = await loadPage()

    expect(data.expenses).toEqual([])
    expect(data.settlements).toEqual([])
    expect(data.balances).toEqual([
      { userId: "a", balance: 0 },
      { userId: "b", balance: 0 },
      { userId: "c", balance: 0 },
    ])
    expect(data.hasFormerPayer).toBe(false)
  })

  it("requires no payments when existing expenses cancel out", async () => {
    vi.mocked(listExpenses).mockResolvedValue({
      ok: true,
      data: ["a", "b", "c"].map((id) => ({
        ...DINNER,
        id,
        payerId: id,
        paidBy: { id, name: id.toUpperCase() },
      })),
    })

    const data = await loadPage()
    expect(data.settlements).toEqual([])
    expect(data.balances.every((entry) => entry.balance === 0)).toBe(true)
  })

  it.each([
    ["deleted their account", null, null, "deleted-account", "Deleted account"],
    [
      "left the trip",
      "fay",
      { id: "fay", name: "Fay" },
      "fay",
      "Fay (left the trip)",
    ],
    // Profiles are only visible to people who share a trip, so the name can be hidden.
    [
      "left and shares no trip with the viewer",
      "fay",
      null,
      "fay",
      "Former member",
    ],
  ])(
    "shows what a payer who %s is owed, for information only",
    async (_case, payerId, paidBy, formerId, formerName) => {
      vi.mocked(listExpenses).mockResolvedValue({
        ok: true,
        data: [{ ...DINNER, payerId, paidBy }],
      })

      const data = await loadPage()

      expect(data.hasFormerPayer).toBe(true)
      expect(data.formerMembers).toEqual([{ id: formerId, name: formerName }])
      expect(data.balances).toEqual([
        { userId: "a", balance: -30 },
        { userId: "b", balance: -30 },
        { userId: "c", balance: -30 },
        { userId: formerId, balance: 90, former: true },
      ])
      expect(data.settlements).toEqual([])
    }
  )

  it("still suggests payments between current members when a former member paid too", async () => {
    vi.mocked(listExpenses).mockResolvedValue({
      ok: true,
      data: [
        { ...DINNER, amount: 60 },
        { ...DINNER, id: "hotel", payerId: "fay", paidBy: null },
      ],
    })

    const data = await loadPage()

    // Shares are 50 each: A is owed 10, B and C owe 50, Fay is owed 90 outside the app.
    expect(data.settlements).toEqual([{ from: "b", to: "a", amount: 10 }])
    expect(data.formerMembers).toEqual([{ id: "fay", name: "Former member" }])
  })

  it("charges a member who joined after an expense nothing for it", async () => {
    vi.mocked(getTrip).mockResolvedValue({
      ok: true,
      data: {
        ...TRIP,
        members: TRIP.members.map((member) =>
          member.id === "c"
            ? { ...member, joinedAt: "2026-12-21T10:00:00Z" }
            : member
        ),
      },
    })
    const data = await loadPage()

    expect(data.balances).toEqual([
      { userId: "a", balance: 45 },
      { userId: "b", balance: -45 },
      { userId: "c", balance: 0 },
    ])
    expect(data.settlements).toEqual([{ from: "b", to: "a", amount: 45 }])
  })

  describe("after a live refresh", () => {
    it("turns a payer who just left into an information-only line", async () => {
      const data = await loadPage()
      expect(data.hasFormerPayer).toBe(false)

      // A paid for dinner, then left; the refresh brings only the members list.
      const refreshed = summarizeExpenses(
        data.expenses,
        data.members.filter((member) => member.id !== "a")
      )

      expect(refreshed.hasFormerPayer).toBe(true)
      expect(refreshed.formerMembers).toEqual([
        { id: "a", name: "A (left the trip)" },
      ])
      expect(refreshed.balances).toEqual([
        { userId: "b", balance: -45 },
        { userId: "c", balance: -45 },
        { userId: "a", balance: 90, former: true },
      ])
      expect(refreshed.settlements).toEqual([])
    })

    it("keeps former lines out of settlements when a new expense arrives", async () => {
      vi.mocked(listExpenses).mockResolvedValue({
        ok: true,
        data: [{ ...DINNER, payerId: "fay", paidBy: null }],
      })
      const data = await loadPage()

      const refreshed = summarizeExpenses(
        [{ ...DINNER, id: "taxi", amount: 300 }, ...data.expenses],
        data.members
      )

      expect(refreshed.formerMembers).toEqual(data.formerMembers)
      expect(refreshed.balances.at(-1)).toEqual({
        userId: "fay",
        balance: 90,
        former: true,
      })
      // A is owed 170 and B and C owe 130 each; Fay's 90 is settled outside the app.
      expect(refreshed.settlements).toEqual([
        { from: "b", to: "a", amount: 130 },
        { from: "c", to: "a", amount: 40 },
      ])
    })

    it("drops the former line once the payer rejoins", async () => {
      vi.mocked(listExpenses).mockResolvedValue({
        ok: true,
        data: [
          { ...DINNER, payerId: "fay", paidBy: { id: "fay", name: "Fay" } },
        ],
      })
      const data = await loadPage()

      const refreshed = summarizeExpenses(data.expenses, [
        ...data.members,
        { id: "fay", name: "Fay", joinedAt: JOINED_AT },
      ])

      expect(refreshed.hasFormerPayer).toBe(false)
      expect(refreshed.formerMembers).toEqual([])
      expect(refreshed.balances.some((entry) => entry.former)).toBe(false)
    })
  })

  it.each(["You need to log in first.", "Trip not found"])(
    "does not load expenses or return trip data when access fails (%s)",
    async (error) => {
      vi.mocked(getTrip).mockResolvedValue({ ok: false, error })

      expect(await loadExpensePageData(TRIP_ID)).toEqual({ ok: false, error })
      expect(listExpenses).not.toHaveBeenCalled()
    }
  )

  it("returns a list failure without presenting empty balances", async () => {
    vi.mocked(listExpenses).mockResolvedValue({
      ok: false,
      error: "Expenses unavailable",
    })

    expect(await loadExpensePageData(TRIP_ID)).toEqual({
      ok: false,
      error: "Expenses unavailable",
    })
  })

  it("returns a useful error when the backend throws", async () => {
    vi.mocked(getTrip).mockRejectedValue(new Error("private backend detail"))

    expect(await loadExpensePageData(TRIP_ID)).toEqual({
      ok: false,
      error: "Could not load expenses. Please reload the page to try again.",
    })
    expect(listExpenses).not.toHaveBeenCalled()
  })
})

// Renders the expenses view to plain visible text for layout and copy assertions (#99).
function renderExpensesText(data: ExpensePageData): string {
  return renderToStaticMarkup(
    createElement(ExpensesLive, { tripId: TRIP_ID, initialData: data })
  )
    .replace(/<\/?strong[^>]*>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
}

describe("trip expenses view (#99)", () => {
  it("keeps the standard layout when everyone who paid is still on the trip", async () => {
    const text = renderExpensesText(await loadPage())

    expect(text).toContain("B owes A 30.00.")
    expect(text).toContain("C owes A 30.00.")
    expect(text).toContain("A Is owed 60.00")
    expect(text).toContain("B Owes 30.00")
    expect(text).not.toContain("No longer on the trip")
    expect(text).not.toContain("Information only")
    expect(text).not.toContain("settled outside the app")
  })

  it("separates former and deleted payers under No longer on the trip as settled outside the app", async () => {
    vi.mocked(listExpenses).mockResolvedValue({
      ok: true,
      data: [
        {
          ...DINNER,
          id: "hotel",
          description: "Hotel",
          payerId: "fay",
          paidBy: { id: "fay", name: "Fay" },
        },
        {
          ...DINNER,
          id: "cab",
          description: "Cab",
          amount: 30,
          payerId: "hidden",
          paidBy: null,
        },
        {
          ...DINNER,
          id: "tickets",
          description: "Tickets",
          amount: 30,
          payerId: null,
          paidBy: null,
        },
      ],
    })

    const text = renderExpensesText(await loadPage())

    expect(text).toContain(
      "Some expenses were paid by people who are no longer on the trip."
    )
    expect(text).toContain("Current members are settled up with each other.")
    expect(text).toContain("No longer on the trip Information only")
    expect(text).toContain(
      "Fay (left the trip) Owed 90.00 · settled outside the app"
    )
    expect(text).toContain("Former member Owed 30.00 · settled outside the app")
    expect(text).toContain(
      "Deleted account Owed 30.00 · settled outside the app"
    )
    expect(text).not.toContain("Is owed 90.00")
    expect(text).toContain("Paid by Fay")
    expect(text).toContain("Paid by Former member")
    expect(text).toContain("Paid by Deleted member")
  })
})
