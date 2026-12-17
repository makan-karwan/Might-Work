// @vitest-environment happy-dom
import { createElement } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { listExpenses, type Expense } from "@/lib/expenses"
import { deleteItem, listItems, type ItineraryItem } from "@/lib/itinerary"
import { LIVE_REFRESH_INTERVAL_MS, MAX_LIST_LOADS } from "@/lib/live-updates"
import { failure, success, type Result } from "@/lib/result"
import {
  openCall,
  press,
  renderLivePage,
  waitFor,
} from "@/lib/testing/live-page"
import type { TripDetails } from "@/lib/trips"

import { TripOverviewLive } from "./trip-overview-live"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))
vi.mock("@/lib/itinerary", () => ({
  addItem: vi.fn(),
  deleteItem: vi.fn(),
  listItems: vi.fn(),
  updateItem: vi.fn(),
}))
vi.mock("@/lib/expenses", () => ({ listExpenses: vi.fn() }))
vi.mock("@/lib/trips", () => ({ getTrip: vi.fn() }))
vi.mock("@/lib/invitations", () => ({
  inviteToTrip: vi.fn(),
  listTripInvitations: vi.fn(),
}))

const TRIP_ID = "10000000-0000-0000-0000-000000000001"
const CURSOR = 7
const LOAD_ERROR = "Itinerary could not be loaded"
const TRIP: TripDetails = {
  id: TRIP_ID,
  title: null,
  city: "Paris",
  country: "France",
  imageUrl: null,
  imageCredit: null,
  imageSourceUrl: null,
  startDate: "2027-04-01",
  endDate: "2027-04-03",
  status: "draft",
  organizerId: "a",
  memberCount: 1,
  itemCount: 1,
  members: [
    {
      id: "a",
      name: "Alice",
      email: "alice@example.test",
      role: "organizer",
      joinedAt: "2026-12-01T09:00:00Z",
    },
  ],
}
const LOUVRE: ItineraryItem = {
  id: "louvre",
  tripId: TRIP_ID,
  kind: "activity",
  title: "Louvre",
  date: "2027-04-01",
  startTime: "10:00",
  endTime: "12:00",
  location: null,
  note: null,
  url: null,
  transportMode: null,
  from: null,
  to: null,
  checkOutDate: null,
  addedBy: null,
  createdAt: "2026-12-02T10:00:00Z",
  updatedAt: "2026-12-02T10:00:00Z",
}
const ORSAY: ItineraryItem = { ...LOUVRE, title: "Orsay" }

// What a poll answers when nothing changed, and when an item changed.
const NO_CHANGES = { cursor: CURSOR, seen: [CURSOR], readAt: 1000 }
function itemsChanged(items: ItineraryItem[]) {
  const log = [
    {
      id: CURSOR + 1,
      action: "item_edited",
      summary: "edited an item",
      itemId: LOUVRE.id,
      userName: "Bob",
      createdAt: "2026-12-02T11:00:00Z",
    },
  ]
  return { cursor: CURSOR + 1, seen: [CURSOR + 1], readAt: 2000, log, items }
}

let page: Awaited<ReturnType<typeof renderLivePage>>

// Opens the overview as the server rendered it, with the lists or the errors it got.
async function openOverview(
  initialItemsResult: Result<ItineraryItem[]>,
  initialExpenses: Result<Expense[]> = success([]),
  initialTrip: TripDetails = TRIP
) {
  page = await renderLivePage(
    createElement(TripOverviewLive, {
      initialTrip,
      initialInvitations: success([]),
      initialItemsResult,
      initialExpenses,
      currentUserId: "a",
      initialCursor: CURSOR,
    })
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
})

afterEach(async () => {
  await page.unmount()
  vi.useRealTimers()
})

describe("TripOverviewLive (#119)", () => {
  it("loads the items again after an error until that works, then stops", async () => {
    vi.mocked(listItems)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(failure("Something went wrong."))
      .mockResolvedValueOnce(success([LOUVRE]))
    await openOverview(failure("Something went wrong."))
    expect(page.text()).toContain(LOAD_ERROR)
    expect(page.text()).not.toContain("Add item")

    for (let poll = 0; poll < 2; poll += 1) {
      await page.startPoll()
      await page.answerPoll(NO_CHANGES)
      expect(page.text()).toContain(LOAD_ERROR)
    }

    await page.startPoll()
    await page.answerPoll(NO_CHANGES)
    expect(page.text()).not.toContain(LOAD_ERROR)
    expect(page.text()).toContain("Louvre")
    expect(page.text()).toContain("Add item")
    expect(page.text()).toContain("Invite members")

    await page.startPoll()
    await page.answerPoll(NO_CHANGES)
    expect(listItems).toHaveBeenCalledTimes(3)
    expect(listItems).toHaveBeenCalledWith(TRIP_ID)
  })

  it("does not load items that were there from the start", async () => {
    await openOverview(success([LOUVRE]))
    await page.startPoll()
    await page.answerPoll(NO_CHANGES)
    expect(listItems).not.toHaveBeenCalled()
  })

  it("does not start a second load while one is on its way", async () => {
    vi.mocked(listItems).mockReturnValue(
      openCall<Result<ItineraryItem[]>>().promise
    )
    await openOverview(failure("Something went wrong."))
    for (let poll = 0; poll < 3; poll += 1) {
      await page.startPoll()
      await page.answerPoll(NO_CHANGES)
    }
    expect(listItems).toHaveBeenCalledOnce()
  })

  it("does not replace a poll's items with an older list that was still loading", async () => {
    const loading = openCall<Result<ItineraryItem[]>>()
    vi.mocked(listItems)
      .mockReturnValueOnce(loading.promise)
      .mockResolvedValue(success([ORSAY]))
    await openOverview(failure("Something went wrong."))
    await page.startPoll()
    await page.answerPoll(NO_CHANGES)

    await page.startPoll()
    await page.answerPoll(itemsChanged([ORSAY]))
    expect(page.text()).toContain("Orsay")

    loading.answer(success([LOUVRE]))
    await waitFor(0)
    expect(page.text()).toContain("Orsay")
    expect(page.text()).not.toContain("Louvre")
  })

  it("does not replace the loaded items with those of a poll that started earlier", async () => {
    const loading = openCall<Result<ItineraryItem[]>>()
    vi.mocked(listItems).mockReturnValueOnce(loading.promise)
    await openOverview(failure("Something went wrong."))
    await page.startPoll()
    await page.answerPoll(NO_CHANGES)

    await page.startPoll()
    loading.answer(success([ORSAY]))
    await waitFor(0)
    await page.answerPoll(itemsChanged([LOUVRE]))
    expect(page.text()).toContain("Orsay")
    expect(page.text()).not.toContain("Louvre")
  })

  it("shows the loaded items when a poll brought only other changes in the meantime", async () => {
    const loading = openCall<Result<ItineraryItem[]>>()
    vi.mocked(listItems)
      .mockReturnValueOnce(loading.promise)
      .mockReturnValue(openCall<Result<ItineraryItem[]>>().promise)
    await openOverview(failure("Something went wrong."))
    await page.startPoll()
    await page.answerPoll(NO_CHANGES)

    await page.startPoll()
    // Without `items`, as after an expense was recorded: the page still has no items.
    await page.answerPoll({ ...itemsChanged([]), items: undefined })
    expect(page.text()).toContain(LOAD_ERROR)

    loading.answer(success([LOUVRE]))
    await waitFor(0)
    expect(page.text()).not.toContain(LOAD_ERROR)
    expect(page.text()).toContain("Louvre")
    expect(listItems).toHaveBeenCalledOnce()
  })

  it("stops loading the items when polls keep bringing newer ones", async () => {
    let loading = openCall<Result<ItineraryItem[]>>()
    vi.mocked(listItems).mockImplementation(() => {
      loading = openCall<Result<ItineraryItem[]>>()
      return loading.promise
    })
    await openOverview(failure("Something went wrong."))
    await page.startPoll()
    await page.answerPoll(NO_CHANGES)

    for (let poll = 0; poll < MAX_LIST_LOADS * 2; poll += 1) {
      await page.startPoll()
      await page.answerPoll(itemsChanged([ORSAY]))
      loading.answer(success([LOUVRE]))
      await waitFor(0)
      expect(page.text()).toContain("Orsay")
      expect(page.text()).not.toContain("Louvre")
    }
    expect(listItems).toHaveBeenCalledTimes(MAX_LIST_LOADS)
  })

  it("keeps an item deleted when the items are just being loaded again", async () => {
    const first = openCall<Result<ItineraryItem[]>>()
    const second = openCall<Result<ItineraryItem[]>>()
    vi.mocked(listItems)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
      .mockResolvedValue(success([]))
    vi.mocked(deleteItem).mockResolvedValue(success(null))
    await openOverview(failure("Something went wrong."))
    await page.startPoll()
    await page.answerPoll(NO_CHANGES)
    await page.startPoll()
    await page.answerPoll(itemsChanged([LOUVRE]))
    first.answer(success([LOUVRE]))
    await waitFor(0)
    await press("Delete")
    await press("Delete item")

    second.answer(success([LOUVRE]))
    await waitFor(0)
    expect(document.querySelector("article h3")).toBeNull()
  })

  it("does not load the items again after the page is closed", async () => {
    const loading = openCall<Result<ItineraryItem[]>>()
    vi.mocked(listItems).mockReturnValue(loading.promise)
    await openOverview(failure("Something went wrong."))
    await page.startPoll()
    await page.answerPoll(NO_CHANGES)
    await page.startPoll()
    await page.answerPoll(itemsChanged([ORSAY]))

    await page.unmount()
    loading.answer(success([LOUVRE]))
    await waitFor(0)
    expect(listItems).toHaveBeenCalledOnce()
  })

  it("keeps an item deleted when an older poll still has it", async () => {
    vi.mocked(deleteItem).mockResolvedValue(success(null))
    await openOverview(success([LOUVRE]))
    await page.startPoll()
    await press("Delete")
    await press("Delete item")

    await page.answerPoll(itemsChanged([LOUVRE]))
    expect(document.querySelector("article h3")).toBeNull()
  })

  it("sends no polls while the tab is hidden, and one right away when it is shown", async () => {
    const visibility = vi.spyOn(document, "visibilityState", "get")
    await openOverview(success([LOUVRE]))

    visibility.mockReturnValue("hidden")
    document.dispatchEvent(new Event("visibilitychange"))
    await waitFor(LIVE_REFRESH_INTERVAL_MS * 10)
    expect(page.pollUrls()).toEqual([])

    visibility.mockReturnValue("visible")
    document.dispatchEvent(new Event("visibilitychange"))
    await waitFor(0)
    expect(page.pollUrls()).toHaveLength(1)
  })
})

const EXPENSES_ERROR = "Expenses could not be loaded"
const BOB = {
  id: "b",
  name: "Bob",
  email: "bob@example.test",
  role: "member" as const,
  joinedAt: "2026-12-01T10:00:00Z",
}
const SHARED_TRIP: TripDetails = {
  ...TRIP,
  memberCount: 2,
  members: [...TRIP.members, BOB],
}

// An expense Alice paid on this day of December, shared by everyone on the trip.
function expense(description: string, amount: number, day: number): Expense {
  const date = `2026-12-${String(day).padStart(2, "0")}`
  return {
    id: description,
    tripId: TRIP_ID,
    description,
    amount,
    payerId: "a",
    paidBy: { id: "a", name: "Alice" },
    date,
    createdAt: `${date}T12:00:00Z`,
  }
}

// What a poll answers when an expense was recorded.
function expensesChanged(expenses: Expense[]) {
  const log = [
    {
      id: CURSOR + 1,
      action: "expense_recorded",
      summary: "recorded an expense",
      itemId: null,
      userName: "Bob",
      createdAt: "2026-12-10T12:00:00Z",
    },
  ]
  return { cursor: CURSOR + 1, seen: [CURSOR + 1], readAt: 2000, log, expenses }
}

// The Expenses part of the overview.
function expensesSection(): HTMLElement {
  return document.querySelector<HTMLElement>(
    "section[aria-labelledby=overview-expenses-heading]"
  )!
}

describe("TripOverviewLive expenses", () => {
  it("shows the total, who owes whom and only the latest three expenses", async () => {
    await openOverview(
      success([LOUVRE]),
      success([
        expense("Dinner", 60.1, 9),
        expense("Taxi", 20.2, 8),
        expense("Museum", 10.3, 7),
        expense("Breakfast", 9.4, 6),
      ]),
      SHARED_TRIP
    )
    const section = expensesSection()
    expect(section.textContent).toContain("Total spent: 100.00 in 4 expenses")
    expect(section.textContent).toContain("Bob owes Alice 50.00.")
    expect(
      [...section.querySelectorAll("li p.font-medium")].map(
        (row) => row.textContent
      )
    ).toEqual(["Dinner", "Taxi", "Museum"])
    const link = section.querySelector("a")
    expect(link?.textContent).toBe("Open all expenses")
    expect(link?.getAttribute("href")).toBe(`/trips/${TRIP_ID}/expenses`)
  })

  it("comes before the itinerary", async () => {
    await openOverview(success([LOUVRE]), success([expense("Taxi", 20, 8)]))
    const headings = [...document.querySelectorAll("h2")].map(
      (heading) => heading.textContent
    )
    expect(headings.indexOf("Expenses")).toBeGreaterThanOrEqual(0)
    expect(headings.indexOf("Expenses")).toBeLessThan(
      headings.indexOf("Itinerary")
    )
  })

  it("invites people to record the first expense while there are none", async () => {
    await openOverview(success([]))
    expect(expensesSection().textContent).toContain("No expenses yet.")
    expect(expensesSection().querySelector("a")?.textContent).toBe(
      "Record an expense"
    )
  })

  it("shows an expense another member records while the page is open", async () => {
    await openOverview(success([]), success([]), SHARED_TRIP)
    await page.startPoll()
    await page.answerPoll(expensesChanged([expense("Hotel", 80, 10)]))
    expect(expensesSection().textContent).toContain("Hotel")
    expect(expensesSection().textContent).toContain("Bob owes Alice 40.00.")
  })

  it("updates who owes whom when a member leaves", async () => {
    const hotel = expense("Hotel", 80, 10)
    await openOverview(success([]), success([hotel]), SHARED_TRIP)
    expect(expensesSection().textContent).toContain("Bob owes Alice")

    await page.startPoll()
    await page.answerPoll({
      ...expensesChanged([hotel]),
      members: TRIP.members,
    })
    expect(expensesSection().textContent).not.toContain("Bob")
    expect(expensesSection().textContent).toContain("Everyone is settled up.")
  })

  it("says where to find what is owed to someone who left the trip", async () => {
    const taxi = {
      ...expense("Taxi", 20, 8),
      payerId: "z",
      paidBy: null,
    }
    await openOverview(success([]), success([taxi]))
    expect(expensesSection().textContent).toContain("Former member")
    expect(expensesSection().textContent).toContain(
      "no longer on the trip is listed on the Expenses page"
    )
  })

  it("keeps a Kurdish name apart from the date and amount after it", async () => {
    const name = "دارا علی"
    const dinner = { ...expense("Dinner", 60, 9), paidBy: { id: "a", name } }
    const members = [{ ...TRIP.members[0]!, name }, BOB]
    await openOverview(success([]), success([dinner]), {
      ...SHARED_TRIP,
      members,
    })
    const isolated = [...expensesSection().querySelectorAll("bdi")].map(
      (element) => element.textContent
    )
    expect(isolated).toEqual(["Bob", name, name])
  })

  it("loads expenses again while the items are still loading after both failed", async () => {
    vi.mocked(listItems).mockReturnValue(
      openCall<Result<ItineraryItem[]>>().promise
    )
    vi.mocked(listExpenses).mockResolvedValue(success([expense("Taxi", 20, 8)]))
    await openOverview(
      failure("Something went wrong."),
      failure("Something went wrong.")
    )
    await page.startPoll()
    await page.answerPoll(NO_CHANGES)
    expect(expensesSection().textContent).toContain("Taxi")
    expect(page.text()).toContain(LOAD_ERROR)
    expect(listExpenses).toHaveBeenCalledOnce()
    expect(listItems).toHaveBeenCalledOnce()
  })

  it("does not load expenses again because items changed in the meantime", async () => {
    const loading = openCall<Result<Expense[]>>()
    vi.mocked(listExpenses).mockReturnValue(loading.promise)
    await openOverview(success([LOUVRE]), failure("Something went wrong."))
    await page.startPoll()
    await page.answerPoll(NO_CHANGES)
    await page.startPoll()
    await page.answerPoll(itemsChanged([ORSAY]))

    loading.answer(success([expense("Taxi", 20, 8)]))
    await waitFor(0)
    expect(expensesSection().textContent).toContain("Taxi")
    expect(listExpenses).toHaveBeenCalledOnce()
  })

  it("keeps the itinerary usable and loads expenses again after an error", async () => {
    vi.mocked(listExpenses)
      .mockResolvedValueOnce(failure("Something went wrong."))
      .mockResolvedValueOnce(success([expense("Taxi", 20, 8)]))
    await openOverview(success([LOUVRE]), failure("Something went wrong."))
    expect(page.text()).toContain(EXPENSES_ERROR)
    expect(page.text()).toContain("Louvre")
    expect(page.text()).toContain("Add item")

    await page.startPoll()
    await page.answerPoll(NO_CHANGES)
    expect(page.text()).toContain(EXPENSES_ERROR)

    await page.startPoll()
    await page.answerPoll(NO_CHANGES)
    expect(page.text()).not.toContain(EXPENSES_ERROR)
    expect(expensesSection().textContent).toContain("Taxi")

    await page.startPoll()
    await page.answerPoll(NO_CHANGES)
    expect(listExpenses).toHaveBeenCalledTimes(2)
    expect(listItems).not.toHaveBeenCalled()
  })
})
