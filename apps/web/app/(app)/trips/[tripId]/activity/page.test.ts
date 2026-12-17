import { notFound } from "next/navigation"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { listChangeLog, type ChangeLogEntry } from "@/lib/change-log"
import { failure, success } from "@/lib/result"
import { requireUser } from "@/lib/session"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"

import ActivityPage from "./page"

// Keep the page independent of the browser, user session and database.
vi.mock("next/navigation", () => ({ notFound: vi.fn() }))
vi.mock("@/components/trip/trip-nav", () => ({ TripNav: () => null }))
vi.mock("@/lib/session", () => ({ requireUser: vi.fn() }))
vi.mock("@/lib/change-log", () => ({ listChangeLog: vi.fn() }))

const TRIP_ID = "10000000-0000-0000-0000-000000000001"
const ENTRY: ChangeLogEntry = {
  id: 2,
  action: "item_added",
  summary: "added Museum",
  itemId: null,
  itemTitle: "Museum",
  userName: "Sara",
  createdAt: "2026-12-15T14:30:00Z",
}

// Resolve the server page before rendering its visible text.
async function activityText() {
  const page = await ActivityPage({
    params: Promise.resolve({ tripId: TRIP_ID }),
  })
  return renderToStaticMarkup(page)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
}

describe("Trip activity", () => {
  it("shows who changed what and when in the newest-first order returned by the log", async () => {
    const earlier: ChangeLogEntry = {
      ...ENTRY,
      id: 1,
      action: "trip_created",
      summary: "created the trip",
      userName: "Ali",
      createdAt: "2026-12-14T09:00:00Z",
    }
    vi.mocked(listChangeLog).mockResolvedValueOnce(success([ENTRY, earlier]))

    const text = await activityText()
    expect(requireUser).toHaveBeenCalledWith(`/trips/${TRIP_ID}/activity`)
    expect(listChangeLog).toHaveBeenCalledWith(TRIP_ID)
    expect(text).toContain(
      "Sara added Museum 15 Dec 2026, 14:30 UTC Ali created the trip 14 Dec 2026, 09:00 UTC"
    )
  })

  it("keeps the change visible after the user's account is deleted", async () => {
    vi.mocked(listChangeLog).mockResolvedValueOnce(
      success([{ ...ENTRY, userName: null }])
    )
    expect(await activityText()).toContain("Deleted user added Museum")
  })

  it("shows an empty history message when there are no entries", async () => {
    vi.mocked(listChangeLog).mockResolvedValueOnce(success([]))
    expect(await activityText()).toContain("No activity yet.")
  })

  it("shows the load error instead of an empty history", async () => {
    vi.mocked(listChangeLog).mockResolvedValueOnce(failure("Please try again."))
    const text = await activityText()
    expect(text).toContain("Could not load activity Please try again.")
    expect(text).not.toContain("No activity yet.")
  })

  it("returns a not-found response when trip access is denied", async () => {
    vi.mocked(listChangeLog).mockResolvedValueOnce(failure(TRIP_NOT_FOUND))
    const missing = new Error("Trip unavailable")
    vi.mocked(notFound).mockImplementationOnce(() => {
      throw missing
    })
    await expect(activityText()).rejects.toBe(missing)
    expect(notFound).toHaveBeenCalledOnce()
  })
})
