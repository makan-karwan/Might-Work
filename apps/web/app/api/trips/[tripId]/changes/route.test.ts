import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { getTripChanges } from "@/lib/trip-changes"

import { GET } from "./route"

vi.mock("@/lib/trip-changes", () => ({ getTripChanges: vi.fn() }))

const TRIP = "10000000-0000-0000-0000-000000000001"

function get(query = "") {
  return GET(new NextRequest(`https://rebaz.test/api/trips/${TRIP}/changes${query}`), {
    params: Promise.resolve({ tripId: TRIP }),
  })
}

beforeEach(() => {
  vi.mocked(getTripChanges).mockResolvedValue({ ok: true, data: { cursor: 7 } })
})

describe("GET /api/trips/[tripId]/changes", () => {
  it("returns the cursor on the first check", async () => {
    const response = await get()

    expect(getTripChanges).toHaveBeenCalledWith(TRIP, undefined)
    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(await response.json()).toEqual({ cursor: 7 })
  })

  it("returns the changes after the given cursor", async () => {
    vi.mocked(getTripChanges).mockResolvedValue({ ok: true, data: { cursor: 9, log: [] } })

    const response = await get("?after=7")

    expect(getTripChanges).toHaveBeenCalledWith(TRIP, 7)
    expect(await response.json()).toEqual({ cursor: 9, log: [] })
  })

  it.each(["abc", "-1", "1.5", "", "99999999999999999999"])("rejects an invalid cursor (%s)", async (after) => {
    const response = await get(`?after=${after}`)

    expect(response.status).toBe(400)
    expect(getTripChanges).not.toHaveBeenCalled()
  })

  it.each([
    ["You need to log in first.", 401],
    ["Trip not found", 404],
    ["timeout", 500],
  ])("answers %s with %i", async (error, status) => {
    vi.mocked(getTripChanges).mockResolvedValue({ ok: false, error })

    const response = await get("?after=1")

    expect(response.status).toBe(status)
    expect(await response.json()).toEqual({ error })
  })
})
