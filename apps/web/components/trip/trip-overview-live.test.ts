// @vitest-environment happy-dom
import { createElement } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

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

// Opens the overview as the server rendered it, with the items or the error it got.
async function openOverview(initialItemsResult: Result<ItineraryItem[]>) {
  page = await renderLivePage(
    createElement(TripOverviewLive, {
      initialTrip: TRIP,
      initialInvitations: success([]),
      initialItemsResult,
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
