import { beforeEach, describe, expect, it, vi } from "vitest"

import { listExpenses, type Expense } from "@/lib/expenses"
import { getTrip, type TripDetails } from "@/lib/trips"

import { loadExpensePageData } from "./expense-page-data"

vi.mock("@/lib/trips", () => ({ getTrip: vi.fn() }))
vi.mock("@/lib/expenses", () => ({ listExpenses: vi.fn() }))

const TRIP_ID = "10000000-0000-0000-0000-000000000001"
const JOINED_AT = "2026-12-01T12:00:00Z"

const TRIP: TripDetails = {
  id: TRIP_ID,
  title: "Weekend trip",
  city: "Erbil",
  country: "Iraq",
  imageUrl: null,
  startDate: "2026-12-20",
  endDate: "2026-12-21",
  status: "planning",
  organizerId: "a",
  memberCount: 3,
  itemCount: 0,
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
  paidBy: { id: "a", name: "A" },
  date: "2026-12-20",
  createdAt: "2026-12-20T19:00:00Z",
}

async function loadPage() {
  const result = await loadExpensePageData(TRIP_ID)

  expect(result.ok).toBe(true)

  if (!result.ok) {
    throw new Error(result.error)
  }

  return result.data
}

beforeEach(() => {
  vi.clearAllMocks()

  vi.mocked(getTrip).mockResolvedValue({
    ok: true,
    data: TRIP,
  })

  vi.mocked(listExpenses).mockResolvedValue({
    ok: true,
    data: [DINNER],
  })
})

describe("trip expenses page data", () => {
  it("loads trip information and expenses", async () => {
    const data = await loadPage()

    expect(getTrip).toHaveBeenCalledWith(TRIP_ID)
    expect(listExpenses).toHaveBeenCalledWith(TRIP_ID)

    expect(data.tripTitle).toBe("Weekend trip")
    expect(data.expenses).toEqual([DINNER])
  })

  it("returns only member ids and names in stable order", async () => {
    const data = await loadPage()

    expect(data.members).toEqual([
      { id: "a", name: "A" },
      { id: "b", name: "B" },
      { id: "c", name: "C" },
    ])

    expect(JSON.stringify(data)).not.toContain("@example.test")
  })

  it("uses the city and country when the trip has no title", async () => {
    vi.mocked(getTrip).mockResolvedValue({
      ok: true,
      data: { ...TRIP, title: "" },
    })

    const data = await loadPage()

    expect(data.tripTitle).toBe("Erbil, Iraq")
  })

  it("includes newly recorded expenses when the route refreshes", async () => {
    await loadPage()

    const taxi: Expense = {
      ...DINNER,
      id: "taxi",
      description: "Taxi",
      amount: 30,
      paidBy: { id: "b", name: "B" },
      date: "2026-12-21",
    }

    vi.mocked(listExpenses).mockResolvedValue({
      ok: true,
      data: [taxi, DINNER],
    })

    const data = await loadPage()

    expect(data.expenses).toEqual([taxi, DINNER])
  })

  it.each([
    "You need to log in first.",
    "Trip not found",
  ])("does not load expenses when trip access fails (%s)", async (error) => {
    vi.mocked(getTrip).mockResolvedValue({
      ok: false,
      error,
    })

    expect(await loadExpensePageData(TRIP_ID)).toEqual({
      ok: false,
      error,
    })

    expect(listExpenses).not.toHaveBeenCalled()
  })

  it("returns an expense loading failure", async () => {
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
    vi.mocked(getTrip).mockRejectedValue(
      new Error("private backend detail")
    )

    expect(await loadExpensePageData(TRIP_ID)).toEqual({
      ok: false,
      error: "Could not load expenses. Please reload the page to try again.",
    })

    expect(listExpenses).not.toHaveBeenCalled()
  })
})
