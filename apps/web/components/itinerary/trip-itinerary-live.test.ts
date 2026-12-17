// @vitest-environment happy-dom
import { createElement } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ChangeLogEntry } from "@/lib/change-log"
import {
  inviteToTrip,
  listTripInvitations,
  type TripInvitation,
} from "@/lib/invitations"
import {
  addItem,
  deleteItem,
  listItems,
  updateItem,
  type ItineraryItem,
} from "@/lib/itinerary"
import { MAX_LIST_LOADS } from "@/lib/live-updates"
import { failure, success, type Result } from "@/lib/result"
import {
  fill,
  openCall,
  press,
  renderLivePage,
  submitForm,
} from "@/lib/testing/live-page"
import type { TripDetails } from "@/lib/trips"

import { TripItineraryLive } from "./trip-itinerary-live"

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
const TRIP: TripDetails = {
  id: TRIP_ID,
  title: "Spring break",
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

// An activity at its own hour, so that no two items overlap.
function makeItem(title: string, hour: number): ItineraryItem {
  return {
    id: title.toLowerCase(),
    tripId: TRIP_ID,
    kind: "activity",
    title,
    date: "2027-04-01",
    startTime: `${hour}:00`,
    endTime: `${hour}:45`,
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
}

const LOUVRE = makeItem("Louvre", 10)
const DINNER = makeItem("Dinner", 19)
const CRUISE = makeItem("Cruise", 21)
const BOB: TripInvitation = {
  id: "invitation-1",
  email: "bob@example.test",
  invitedByName: "Alice",
  sentAt: "2026-12-02T10:00:00Z",
}

// A poll response with everything up to `cursor`; a trip change always has a log entry.
function changesAt(cursor: number, lists: object) {
  // Only the fields this test needs, so it still compiles when ChangeLogEntry gets a new one.
  const entry = {
    id: cursor,
    action: "item_edited",
    summary: `did something (${cursor})`,
    itemId: null,
    userName: "Alice",
    createdAt: "2026-12-02T10:00:00Z",
  } as ChangeLogEntry
  return { cursor, seen: [cursor], readAt: cursor, log: [entry], ...lists }
}

let page: Awaited<ReturnType<typeof renderLivePage>>

// The itinerary cards on the page, in order.
function shownTitles(): (string | null)[] {
  return [...document.querySelectorAll("article h3")].map(
    (heading) => heading.textContent
  )
}

// Opens the itinerary as the server rendered it, with the invitations or the error it got.
async function openItinerary(initialInvitations: Result<TripInvitation[]>) {
  page = await renderLivePage(
    createElement(TripItineraryLive, {
      initialTrip: TRIP,
      initialItems: [LOUVRE],
      initialInvitations,
      currentUserId: "a",
      initialCursor: CURSOR,
    })
  )
}

beforeEach(async () => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.mocked(listItems).mockResolvedValue(success([LOUVRE]))
  await openItinerary(success([]))
})

afterEach(async () => {
  await page.unmount()
  vi.useRealTimers()
})

describe("TripItineraryLive (#119)", () => {
  it("keeps an item deleted when an older poll still has it", async () => {
    vi.mocked(deleteItem).mockResolvedValue(success(null))
    await page.startPoll()
    await press("Delete")
    await press("Delete item")
    expect(deleteItem).toHaveBeenCalledWith(LOUVRE.id)
    expect(shownTitles()).toEqual([])

    // Read before the delete was saved, with a dinner that another member just added.
    await page.answerPoll(changesAt(8, { items: [LOUVRE, DINNER] }))
    expect(shownTitles()).toEqual([])
    expect(page.text()).not.toContain("did something (8)")

    // The page asks for the same changes again at once, so the dinner is not lost.
    const [first, second] = page.pollUrls()
    expect(second).toBe(first)
    await page.answerPoll(changesAt(9, { items: [DINNER] }))
    expect(shownTitles()).toEqual(["Dinner"])
    expect(page.text()).toContain("did something (9)")
  })

  it("keeps an edit when an older poll still has the item as it was", async () => {
    vi.mocked(updateItem).mockResolvedValue(
      success({ ...LOUVRE, title: "Orsay", updatedAt: "2026-12-02T11:00:00Z" })
    )
    await press("Edit")
    await fill("itinerary-title", "Orsay")
    await page.startPoll()
    await submitForm()
    expect(shownTitles()).toEqual(["Orsay"])

    await page.answerPoll(changesAt(8, { items: [LOUVRE] }))
    expect(shownTitles()).toEqual(["Orsay"])
  })

  it("keeps an added item when an older poll does not have it yet", async () => {
    vi.mocked(addItem).mockResolvedValue(success(DINNER))
    await openAddForm()
    await page.startPoll()
    await submitForm()
    expect(shownTitles()).toEqual(["Louvre", "Dinner"])

    await page.answerPoll(changesAt(8, { items: [LOUVRE] }))
    expect(shownTitles()).toEqual(["Louvre", "Dinner"])
  })

  it("keeps the items loaded before saving when an older poll does not have them all", async () => {
    vi.mocked(listItems).mockResolvedValue(success([LOUVRE, CRUISE]))
    vi.mocked(addItem).mockReturnValue(
      openCall<Result<ItineraryItem>>().promise
    )
    await openAddForm()
    await page.startPoll()
    await submitForm()
    expect(shownTitles()).toEqual(["Louvre", "Cruise"])

    await page.answerPoll(changesAt(8, { items: [LOUVRE] }))
    expect(shownTitles()).toEqual(["Louvre", "Cruise"])
  })

  it("keeps a poll's items when the list loaded before saving is older", async () => {
    const loading = openCall<Result<ItineraryItem[]>>()
    vi.mocked(listItems).mockReturnValue(loading.promise)
    vi.mocked(addItem).mockResolvedValue(success(DINNER))
    await openAddForm()
    await submitForm()
    await page.startPoll()
    await page.answerPoll(changesAt(8, { items: [LOUVRE, CRUISE] }))

    loading.answer(success([LOUVRE]))
    await page.startPoll()
    expect(addItem).toHaveBeenCalledOnce()
    expect(shownTitles()).toEqual(["Louvre", "Dinner", "Cruise"])
  })

  it("keeps a sent invitation when an older poll does not have it yet", async () => {
    await sendInvitation()
    await page.answerPoll(changesAt(8, { invitations: [] }))
    expect(page.text()).toContain("Waiting to join (1)")
    expect(page.text()).toContain("Inviting")
  })

  it("loads the invitations again when a poll brought changes in the meantime", async () => {
    const loading = openCall<Result<TripInvitation[]>>()
    vi.mocked(listTripInvitations).mockReturnValueOnce(loading.promise)
    await sendInvitation()
    expect(page.text()).not.toContain("Waiting to join")

    // Bob accepts right away: the poll knows that, the list that is still loading does not.
    vi.mocked(listTripInvitations).mockResolvedValue(success([]))
    await page.answerPoll(changesAt(9, { invitations: [] }))
    loading.answer(success([BOB]))
    await page.startPoll()
    expect(listTripInvitations).toHaveBeenCalledTimes(2)
    expect(page.text()).not.toContain("Waiting to join")
  })

  it("shows a sent invitation when a poll brought only other changes in the meantime", async () => {
    await page.unmount()
    await openItinerary(failure("Something went wrong."))
    const loading = openCall<Result<TripInvitation[]>>()
    vi.mocked(listTripInvitations).mockReturnValueOnce(loading.promise)
    await sendInvitation()
    await page.answerPoll(changesAt(8, { items: [LOUVRE, DINNER] }))

    loading.answer(success([BOB]))
    await page.startPoll()
    expect(page.text()).toContain("Waiting to join (1)")
    expect(listTripInvitations).toHaveBeenCalledOnce()
  })

  it("stops loading the invitations when polls keep bringing newer ones, until the next invite", async () => {
    const loads = Array.from({ length: MAX_LIST_LOADS }, () =>
      openCall<Result<TripInvitation[]>>()
    )
    for (const { promise } of loads) {
      vi.mocked(listTripInvitations).mockReturnValueOnce(promise)
    }
    await sendInvitation()
    for (const [index, { answer }] of loads.entries()) {
      await page.answerPoll(changesAt(8 + index, { invitations: [] }))
      answer(success([BOB]))
      await page.startPoll()
    }
    expect(listTripInvitations).toHaveBeenCalledTimes(MAX_LIST_LOADS)
    expect(page.text()).not.toContain("Waiting to join")

    await fill("invite-email", BOB.email)
    await submitForm()
    expect(listTripInvitations).toHaveBeenCalledTimes(MAX_LIST_LOADS + 1)
    expect(page.text()).toContain("Waiting to join (1)")
  })
})

// Opens the form for a new item and fills in the dinner.
async function openAddForm() {
  await press("Add item")
  await fill("itinerary-title", DINNER.title)
  await fill("itinerary-start-time", DINNER.startTime)
  await fill("itinerary-end-time", DINNER.endTime)
}

// Invites Bob while a poll is on its way.
async function sendInvitation() {
  vi.mocked(inviteToTrip).mockResolvedValue(
    success({ id: BOB.id, emailed: true })
  )
  vi.mocked(listTripInvitations).mockResolvedValue(success([BOB]))
  await press("Invite members")
  await fill("invite-email", BOB.email)
  await page.startPoll()
  await submitForm()
}
