import { beforeEach, describe, expect, it, vi } from "vitest"

import { listMyInvitations, type MyInvitation } from "@/lib/invitations"
import { failure, NOT_LOGGED_IN, success } from "@/lib/result"
import { listMyTrips, type TripSummary } from "@/lib/trips"

import { GET } from "./route"

vi.mock("@/lib/trips", () => ({ listMyTrips: vi.fn() }))
vi.mock("@/lib/invitations", () => ({ listMyInvitations: vi.fn() }))

const SAMPLE_TRIP: TripSummary = {
  id: "10000000-0000-0000-0000-000000000001",
  title: "Spring trip",
  city: "Istanbul",
  country: "Türkiye",
  imageUrl: null,
  imageCredit: null,
  imageSourceUrl: null,
  startDate: "2027-04-10",
  endDate: "2027-04-14",
  status: "planning",
  organizerId: "u1",
  memberCount: 2,
  itemCount: 3,
}

const SAMPLE_INVITATION: MyInvitation = {
  id: "20000000-0000-0000-0000-000000000001",
  tripId: SAMPLE_TRIP.id,
  city: "Istanbul",
  country: "Türkiye",
  startDate: "2027-04-10",
  endDate: "2027-04-14",
  memberCount: 2,
  invitedByName: "Alice",
  sentAt: "2026-12-15T10:00:00Z",
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/my-trips", () => {
  it("returns trips and pending invitations with no-store caching", async () => {
    vi.mocked(listMyTrips).mockResolvedValue(success([SAMPLE_TRIP]))
    vi.mocked(listMyInvitations).mockResolvedValue(success([SAMPLE_INVITATION]))

    const response = await GET()

    expect(response.status).toBe(200)
    expect(response.headers.get("Cache-Control")).toBe("no-store")
    expect(await response.json()).toEqual({
      trips: [SAMPLE_TRIP],
      invitations: [SAMPLE_INVITATION],
    })
  })

  it.each([
    [NOT_LOGGED_IN, 401],
    ["Something went wrong. Please try again.", 500],
  ])("maps listMyTrips failure (%s) to HTTP %i", async (error, status) => {
    vi.mocked(listMyTrips).mockResolvedValue(failure(error))
    vi.mocked(listMyInvitations).mockResolvedValue(success([]))

    const response = await GET()

    expect(response.status).toBe(status)
    expect(await response.json()).toEqual({ error })
  })

  it.each([
    [NOT_LOGGED_IN, 401],
    ["Something went wrong. Please try again.", 500],
  ])(
    "maps listMyInvitations failure (%s) to HTTP %i",
    async (error, status) => {
      vi.mocked(listMyTrips).mockResolvedValue(success([SAMPLE_TRIP]))
      vi.mocked(listMyInvitations).mockResolvedValue(failure(error))

      const response = await GET()

      expect(response.status).toBe(status)
      expect(await response.json()).toEqual({ error })
    }
  )
})
