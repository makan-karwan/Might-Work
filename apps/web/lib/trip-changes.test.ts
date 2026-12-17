import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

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

afterEach(() => {
  vi.useRealTimers()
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

    expect(await getTripChanges(TRIP, 41)).toEqual({ ok: true, data: { cursor: 41, seen: [] } })
    expect(query.calls).toContainEqual(["or", [expect.stringMatching(/^id\.gt\.41,created_at\.gte\./)]])
    expect(listChangeLog).not.toHaveBeenCalled()
  })

  it("re-reads the last 30 seconds of the log", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-17T10:00:30.000Z"))
    const query = logEntries([])

    await getTripChanges(TRIP, 41)

    expect(query.calls).toContainEqual(["or", ["id.gt.41,created_at.gte.2026-12-17T10:00:00.000Z"]])
  })

  it("does not report recent entries the page has already handled", async () => {
    logEntries([
      { id: 42, action: "item_added" },
      { id: 41, action: "expense_recorded" },
    ])

    expect(await getTripChanges(TRIP, 42, [41, 42])).toEqual({
      ok: true,
      data: { cursor: 42, seen: [42, 41] },
    })
    expect(listItems).not.toHaveBeenCalled()
    expect(listExpenses).not.toHaveBeenCalled()
    expect(listChangeLog).not.toHaveBeenCalled()
  })

  it("returns only the lists that changed, and the new log entries", async () => {
    logEntries([
      { id: 43, action: "item_deleted" },
      { id: 42, action: "item_added" },
    ])

    expect(await getTripChanges(TRIP, 41)).toEqual({
      ok: true,
      data: { cursor: 43, seen: [43, 42], items: ["item"], log: [{ id: 12 }] },
    })
    expect(listChangeLog).toHaveBeenCalledWith(TRIP, [43, 42])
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
        seen: [45, 44, 43],
        expenses: ["expense"],
        members: ["member"],
        invitations: ["invitation"],
        log: [{ id: 12 }],
      },
    })
    expect(listItems).not.toHaveBeenCalled()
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

// A change log table where each row becomes visible when it commits, not when it is numbered, and
// that answers the filters getTripChanges uses (gt, or, order, limit, eq).
function changeLogTable(rows: { id: number; action: string; created_at: string }[]) {
  const query = {
    filters: [] as ((row: (typeof rows)[number]) => boolean)[],
    max: Infinity,
    eq: () => query,
    select: () => query,
    order: () => query,
    limit: (max: number) => {
      query.max = max
      return query
    },
    gt: (_column: string, value: number) => {
      query.filters.push((row) => row.id > value)
      return query
    },
    or: (expression: string) => {
      const [, id = "", since = ""] = /^id\.gt\.(\d+),created_at\.gte\.(.+)$/.exec(expression) ?? []
      query.filters.push((row) => row.id > Number(id) || row.created_at >= since)
      return query
    },
    then: (resolve: (result: unknown) => void) => {
      const data = rows
        .filter((row) => query.filters.every((filter) => filter(row)))
        .sort((first, second) => second.id - first.id)
        .slice(0, query.max)
      resolve({ data, error: null })
    },
  }
  return query
}

describe("getTripChanges with a change that commits out of order", () => {
  const T0 = new Date("2026-12-17T10:00:00.000Z")
  const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000).toISOString()

  // Runs one check against the rows that are committed so far.
  async function check(
    committed: { id: number; action: string; created_at: string }[],
    after: number,
    seen: number[]
  ) {
    supabase.from
      .mockReturnValueOnce(fakeQuery({ data: { user_id: "u1" } }))
      .mockReturnValueOnce(changeLogTable(committed) as never)
    return getTripChanges(TRIP, after, seen)
  }

  it("delivers entry 41 even though 42 was seen first", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(at(5))
    // Id 41 was numbered first, but id 42 commits first.
    const expense = { id: 42, action: "expense_recorded", created_at: at(1) }
    const item = { id: 41, action: "item_added", created_at: at(0) }

    const first = await check([expense], 40, [])
    expect(first).toMatchObject({ ok: true, data: { cursor: 42, seen: [42], expenses: ["expense"] } })
    expect(listItems).not.toHaveBeenCalled()

    // Item 41 commits after the page's cursor moved to 42.
    vi.setSystemTime(at(10))
    const second = await check([expense, item], 42, [42])
    expect(second).toMatchObject({ ok: true, data: { cursor: 42, seen: [42, 41], items: ["item"] } })
    expect(listChangeLog).toHaveBeenLastCalledWith(TRIP, [41])
    expect(listExpenses).toHaveBeenCalledOnce()

    // The next checks do not report either entry again.
    vi.setSystemTime(at(15))
    expect(await check([expense, item], 42, [42, 41])).toEqual({
      ok: true,
      data: { cursor: 42, seen: [42, 41] },
    })
    expect(listItems).toHaveBeenCalledOnce()
  })

  it("stops re-reading an entry once it is older than the window", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(at(31))

    const result = await check([{ id: 42, action: "expense_recorded", created_at: at(0) }], 42, [])

    expect(result).toEqual({ ok: true, data: { cursor: 42, seen: [] } })
  })
})
