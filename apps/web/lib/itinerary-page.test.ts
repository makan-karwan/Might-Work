import { beforeEach, describe, expect, it, vi } from "vitest"

import { listItems, type ItineraryItem } from "@/lib/itinerary"
import { failure, NOT_LOGGED_IN, success } from "@/lib/result"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"
import { getTrip, type TripDetails } from "@/lib/trips"

import { loadItineraryPageData } from "./itinerary-page"

vi.mock("@/lib/trips", () => ({ getTrip: vi.fn() }))
vi.mock("@/lib/itinerary", () => ({ listItems: vi.fn() }))

const TRIP_ID = "10000000-0000-0000-0000-000000000001"

const SAMPLE_TRIP: TripDetails = {
  id: TRIP_ID,
  title: "Spring Break",
  city: "Istanbul",
  country: "Türkiye",
  imageUrl: null,
  imageCredit: null,
  imageSourceUrl: null,
  startDate: "2027-01-10",
  endDate: "2027-01-12",
  status: "planning",
  organizerId: "u1",
  memberCount: 2,
  itemCount: 1,
  members: [
    {
      id: "u1",
      name: "Alice",
      email: "alice@example.com",
      role: "organizer",
      joinedAt: "2026-12-01T10:00:00Z",
    },
  ],
}

const SAMPLE_ITEMS: ItineraryItem[] = [
  {
    id: "30000000-0000-0000-0000-000000000001",
    tripId: TRIP_ID,
    kind: "activity",
    title: "Bosphorus ferry",
    date: "2027-01-10",
    startTime: "10:00",
    endTime: "12:00",
    location: "Eminönü",
    note: null,
    url: null,
    transportMode: null,
    from: null,
    to: null,
    checkOutDate: null,
    addedBy: { id: "u1", name: "Alice" },
    createdAt: "2026-12-11T10:00:00Z",
    updatedAt: "2026-12-11T10:00:00Z",
  },
]

beforeEach(() => {
  vi.clearAllMocks()
})

describe("loadItineraryPageData", () => {
  it("loads the trip and its itinerary items together", async () => {
    vi.mocked(getTrip).mockResolvedValue(success(SAMPLE_TRIP))
    vi.mocked(listItems).mockResolvedValue(success(SAMPLE_ITEMS))

    expect(await loadItineraryPageData(TRIP_ID)).toEqual(
      success({ trip: SAMPLE_TRIP, items: SAMPLE_ITEMS })
    )
    expect(getTrip).toHaveBeenCalledWith(TRIP_ID)
    expect(listItems).toHaveBeenCalledWith(TRIP_ID)
  })

  it("returns the trip error when the user is not logged in or not a member", async () => {
    vi.mocked(getTrip).mockResolvedValue(failure(NOT_LOGGED_IN))
    vi.mocked(listItems).mockResolvedValue(failure(NOT_LOGGED_IN))

    expect(await loadItineraryPageData(TRIP_ID)).toEqual(failure(NOT_LOGGED_IN))

    vi.mocked(getTrip).mockResolvedValue(failure(TRIP_NOT_FOUND))
    vi.mocked(listItems).mockResolvedValue(failure(TRIP_NOT_FOUND))

    expect(await loadItineraryPageData(TRIP_ID)).toEqual(
      failure(TRIP_NOT_FOUND)
    )
  })

  it("returns the items error when loading items fails", async () => {
    vi.mocked(getTrip).mockResolvedValue(success(SAMPLE_TRIP))
    vi.mocked(listItems).mockResolvedValue(failure("Database timeout"))

    expect(await loadItineraryPageData(TRIP_ID)).toEqual(
      failure("Database timeout")
    )
  })

  it("catches unexpected exceptions and returns a friendly error", async () => {
    vi.mocked(getTrip).mockRejectedValue(new Error("network down"))
    vi.mocked(listItems).mockResolvedValue(success([]))

    expect(await loadItineraryPageData(TRIP_ID)).toEqual(
      failure(
        "Could not load the itinerary. Please reload the page to try again."
      )
    )
  })
})
