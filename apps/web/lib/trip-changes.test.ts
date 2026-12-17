import { beforeEach, describe, expect, it, vi } from "vitest"

import { listChangeLog } from "@/lib/change-log"
import { listExpenses } from "@/lib/expenses"
import { listTripInvitations } from "@/lib/invitations"
import { listItems } from "@/lib/itinerary"
import { createClient } from "@/lib/supabase/server"
import { fakeQuery, fakeSupabase, type FakeSupabase } from "@/lib/testing/fake-supabase"
import { getTrip } from "@/lib/trips"

import { getTripChanges } from "./trip-changes"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/lib/change-log", () => ({ listChangeLog: vi.fn() }))
vi.mock("@/lib/expenses", () => ({ listExpenses: vi.fn() }))
vi.mock("@/lib/invitations", () => ({ listTripInvitations: vi.fn() }))
vi.mock("@/lib/itinerary", () => ({ listItems: vi.fn() }))
vi.mock("@/lib/trips", () => ({ getTrip: vi.fn() }))

const TRIP = "10000000-0000-0000-0000-000000000001"
let supabase: FakeSupabase

const ok = <T>(data: T) => ({ ok: true as const, data })

beforeEach(() => {
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null })
  vi.mocked(listChangeLog).mockResolvedValue(ok([{ id: 12 }]) as never)
  vi.mocked(listItems).mockResolvedValue(ok(["item"]) as never)
  vi.mocked(listExpenses).mockResolvedValue(ok(["expense"]) as never)
  vi.mocked(listTripInvitations).mockResolvedValue(ok(["invitation"]) as never)
  vi.mocked(getTrip).mockResolvedValue(ok({ members: ["member"] }) as never)
})

// The first query checks membership; the second reads the new log entries.
function logEntries(entries: { id: number; action: string }[] | null, error?: object) {
  const query = fakeQuery({ data: entries, error })
  supabase.from.mockReturnValueOnce(fakeQuery({ data: { user_id: "u1" } })).mockReturnValueOnce(query)
  return query
}

describe("getTripChanges", () => {
  it("returns the latest cursor when the page first loads", async () => {
    const query = logEntries([{ id: 41, action: "item_added" }])

    expect(await getTripChanges(TRIP)).toEqual({ ok: true, data: { cursor: 41 } })
    expect(query.calls).toContainEqual(["limit", [1]])
    expect(listItems).not.toHaveBeenCalled()
  })

  it("starts from 0 for a trip with no log yet", async () => {
    logEntries([])

    expect(await getTripChanges(TRIP)).toEqual({ ok: true, data: { cursor: 0 } })
  })

  it("reports nothing when nothing changed, keeping the cursor", async () => {
    const query = logEntries([])

    expect(await getTripChanges(TRIP, 41)).toEqual({ ok: true, data: { cursor: 41 } })
    expect(query.calls).toContainEqual(["gt", ["id", 41]])
    expect(listChangeLog).not.toHaveBeenCalled()
  })

  it("returns only the lists that changed, and the new log entries", async () => {
    logEntries([
      { id: 43, action: "item_deleted" },
      { id: 42, action: "item_added" },
    ])

    expect(await getTripChanges(TRIP, 41)).toEqual({
      ok: true,
      data: { cursor: 43, items: ["item"], log: [{ id: 12 }] },
    })
    expect(listChangeLog).toHaveBeenCalledWith(TRIP, 41)
    expect(listExpenses).not.toHaveBeenCalled()
    expect(getTrip).not.toHaveBeenCalled()
  })

  it("returns members and invitations when someone joins, and expenses when they change", async () => {
    logEntries([
      { id: 45, action: "member_joined" },
      { id: 44, action: "expense_recorded" },
      { id: 43, action: "trip_created" },
    ])

    expect(await getTripChanges(TRIP, 42)).toEqual({
      ok: true,
      data: {
        cursor: 45,
        expenses: ["expense"],
        members: ["member"],
        invitations: ["invitation"],
        log: [{ id: 12 }],
      },
    })
    expect(listItems).not.toHaveBeenCalled()
  })

  // toMatchObject: the response may carry other polling fields besides the refreshed lists.
  it("returns members and expenses when someone leaves", async () => {
    logEntries([{ id: 51, action: "member_left" }])

    expect(await getTripChanges(TRIP, 50)).toMatchObject({
      ok: true,
      data: { cursor: 51, members: ["member"], expenses: ["expense"], log: [{ id: 12 }] },
    })
    expect(listItems).not.toHaveBeenCalled()
    expect(listTripInvitations).not.toHaveBeenCalled()
  })

  it("returns invitations when one is withdrawn", async () => {
    logEntries([{ id: 52, action: "invitation_withdrawn" }])

    expect(await getTripChanges(TRIP, 51)).toMatchObject({
      ok: true,
      data: { cursor: 52, invitations: ["invitation"], log: [{ id: 12 }] },
    })
    expect(getTrip).not.toHaveBeenCalled()
    expect(listExpenses).not.toHaveBeenCalled()
  })

  it("returns only the new log entries when the trip details are edited", async () => {
    logEntries([{ id: 53, action: "trip_edited" }])

    expect(await getTripChanges(TRIP, 52)).toMatchObject({
      ok: true,
      data: { cursor: 53, log: [{ id: 12 }] },
    })
    expect(getTrip).not.toHaveBeenCalled()
    expect(listItems).not.toHaveBeenCalled()
    expect(listExpenses).not.toHaveBeenCalled()
    expect(listTripInvitations).not.toHaveBeenCalled()
  })

  it("says Trip not found for a trip the user is not on", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await getTripChanges(TRIP, 1)).toEqual({ ok: false, error: "Trip not found" })
  })

  it("passes on an error reading the log", async () => {
    logEntries(null, { message: "timeout" })

    expect(await getTripChanges(TRIP, 1)).toEqual({ ok: false, error: "Something went wrong. Please try again." })
  })

  it("passes on an error reading a changed list", async () => {
    logEntries([{ id: 2, action: "member_invited" }])
    vi.mocked(listTripInvitations).mockResolvedValue({ ok: false, error: "boom" })

    expect(await getTripChanges(TRIP, 1)).toEqual({ ok: false, error: "boom" })
  })
})
