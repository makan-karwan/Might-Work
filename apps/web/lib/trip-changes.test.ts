import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { listChangeLog } from "@/lib/change-log"
import { listExpenses } from "@/lib/expenses"
import { listTripInvitations } from "@/lib/invitations"
import { listItems } from "@/lib/itinerary"
import { createClient } from "@/lib/supabase/server"
import {
  fakeQuery,
  fakeSupabase,
  type FakeSupabase,
} from "@/lib/testing/fake-supabase"
import { getTrip } from "@/lib/trips"

import { getTripChanges } from "./trip-changes"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/lib/change-log", () => ({ listChangeLog: vi.fn() }))
vi.mock("@/lib/expenses", () => ({ listExpenses: vi.fn() }))
vi.mock("@/lib/invitations", () => ({ listTripInvitations: vi.fn() }))
vi.mock("@/lib/itinerary", () => ({ listItems: vi.fn() }))
vi.mock("@/lib/trips", () => ({ getTrip: vi.fn() }))

const TRIP = "10000000-0000-0000-0000-000000000001"
const NOW = new Date("2026-12-17T10:00:30.000Z")
let supabase: FakeSupabase

const ok = <T>(data: T) => ({ ok: true as const, data })

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
  supabase.auth.getUser.mockResolvedValue({
    data: { user: { id: "u1" } },
    error: null,
  })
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
function logEntries(
  entries: { id: number; action: string; created_at?: string }[] | null,
  error?: object
) {
  const query = fakeQuery({
    data:
      entries?.map((entry) => ({ created_at: NOW.toISOString(), ...entry })) ??
      null,
    error,
  })
  supabase.from
    .mockReturnValueOnce(fakeQuery({ data: { user_id: "u1" } }))
    .mockReturnValueOnce(query)
  return query
}

describe("getTripChanges", () => {
  it("returns the latest cursor when the page first loads", async () => {
    const query = logEntries([{ id: 41, action: "item_added" }])

    expect(await getTripChanges(TRIP)).toEqual({
      ok: true,
      data: { cursor: 41 },
    })
    expect(query.calls).toContainEqual(["limit", [1]])
    expect(listItems).not.toHaveBeenCalled()
  })

  it("starts from 0 for a trip with no log yet", async () => {
    logEntries([])

    expect(await getTripChanges(TRIP)).toEqual({
      ok: true,
      data: { cursor: 0 },
    })
  })

  it("reports nothing when nothing changed, keeping the cursor", async () => {
    const query = logEntries([])

    expect(await getTripChanges(TRIP, 41)).toEqual({
      ok: true,
      data: { cursor: 41, seen: [], readAt: NOW.getTime() },
    })
    expect(query.calls).toContainEqual([
      "or",
      [expect.stringMatching(/^id\.gt\.41,created_at\.gte\./)],
    ])
    expect(listChangeLog).not.toHaveBeenCalled()
  })

  it("re-reads the 30 seconds before the previous check", async () => {
    const query = logEntries([])

    await getTripChanges(TRIP, 41, [], NOW.getTime() - 5_000)

    expect(query.calls).toContainEqual([
      "or",
      ["id.gt.41,created_at.gte.2026-12-17T09:59:55.000Z"],
    ])
  })

  it("re-reads the last 30 seconds when there is no previous check", async () => {
    const query = logEntries([])

    await getTripChanges(TRIP, 41)

    expect(query.calls).toContainEqual([
      "or",
      ["id.gt.41,created_at.gte.2026-12-17T10:00:00.000Z"],
    ])
  })

  it("looks back to the previous check however long ago it was, but never forward", async () => {
    const tooOld = logEntries([])
    await getTripChanges(TRIP, 41, [], NOW.getTime() - 3_600_000)
    expect(tooOld.calls).toContainEqual([
      "or",
      ["id.gt.41,created_at.gte.2026-12-17T09:00:00.000Z"],
    ])

    const future = logEntries([])
    await getTripChanges(TRIP, 41, [], NOW.getTime() + 3_600_000)
    expect(future.calls).toContainEqual([
      "or",
      ["id.gt.41,created_at.gte.2026-12-17T10:00:00.000Z"],
    ])
  })

  it("sends back at most the 500 newest ids", async () => {
    const entries = Array.from({ length: 600 }, (_, index) => ({
      id: 700 - index,
      action: "item_added",
    }))
    logEntries(entries)

    const result = await getTripChanges(TRIP, 100, [])

    expect(result).toMatchObject({ ok: true, data: { cursor: 700 } })
    const seen = result.ok ? (result.data.seen ?? []) : []
    expect(seen).toHaveLength(500)
    expect(seen[0]).toBe(700)
    expect(seen[499]).toBe(201)
  })

  it("on the first check, takes recent entries up to the cursor to be on the page already", async () => {
    logEntries([
      { id: 43, action: "item_added" },
      { id: 42, action: "expense_recorded" },
      { id: 41, action: "item_deleted" },
    ])

    expect(await getTripChanges(TRIP, 42)).toEqual({
      ok: true,
      data: {
        cursor: 43,
        seen: [43, 42, 41],
        readAt: NOW.getTime(),
        items: ["item"],
        log: [{ id: 12 }],
      },
    })
    expect(listChangeLog).toHaveBeenCalledWith(TRIP, [43])
    expect(listExpenses).not.toHaveBeenCalled()
  })

  it("on the first check, reports nothing when every recent entry is up to the cursor", async () => {
    logEntries([{ id: 42, action: "expense_recorded" }])

    expect(await getTripChanges(TRIP, 42)).toEqual({
      ok: true,
      data: { cursor: 42, seen: [42], readAt: NOW.getTime() },
    })
    expect(listChangeLog).not.toHaveBeenCalled()
  })

  it("only sends back the entries the next check reads again", async () => {
    logEntries([
      { id: 44, action: "item_added", created_at: "2026-12-17T10:00:29.000Z" },
      { id: 43, action: "item_added", created_at: "2026-12-17T10:00:00.000Z" },
      { id: 42, action: "item_added", created_at: "2026-12-17T09:59:59.999Z" },
      { id: 41, action: "item_added", created_at: "2026-12-17T09:50:00.000Z" },
    ])

    const result = await getTripChanges(TRIP, 41, [43, 42])

    expect(result).toMatchObject({
      ok: true,
      data: { cursor: 44, seen: [44, 43] },
    })
  })

  it("does not report recent entries the page has already handled", async () => {
    logEntries([
      { id: 42, action: "item_added" },
      { id: 41, action: "expense_recorded" },
    ])

    expect(await getTripChanges(TRIP, 42, [41, 42])).toEqual({
      ok: true,
      data: { cursor: 42, seen: [42, 41], readAt: NOW.getTime() },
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
      data: {
        cursor: 43,
        seen: [43, 42],
        readAt: NOW.getTime(),
        items: ["item"],
        log: [{ id: 12 }],
      },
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
        readAt: NOW.getTime(),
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
      data: {
        cursor: 51,
        members: ["member"],
        expenses: ["expense"],
        log: [{ id: 12 }],
      },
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

    expect(await getTripChanges(TRIP, 1)).toEqual({
      ok: false,
      error: "Trip not found",
    })
  })

  it("passes on an error reading the log", async () => {
    logEntries(null, { message: "timeout" })

    expect(await getTripChanges(TRIP, 1)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })

  it("passes on an error reading a changed list", async () => {
    logEntries([{ id: 2, action: "member_invited" }])
    vi.mocked(listTripInvitations).mockResolvedValue({
      ok: false,
      error: "boom",
    })

    expect(await getTripChanges(TRIP, 1)).toEqual({ ok: false, error: "boom" })
  })
})

// A change log table where each row becomes visible when it commits, not when it is numbered, and
// that answers the filters getTripChanges uses (gt, or, order, limit, eq).
function changeLogTable(
  rows: { id: number; action: string; created_at: string }[]
) {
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
      const [, id = "", since = ""] =
        /^id\.gt\.(\d+),created_at\.gte\.(.+)$/.exec(expression) ?? []
      query.filters.push(
        (row) => row.id > Number(id) || row.created_at >= since
      )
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
  const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000)
  const ms = (seconds: number) => at(seconds).getTime()

  // Id 41 was numbered first (and its transaction began first), but id 42 commits first.
  const expense = {
    id: 42,
    action: "expense_recorded",
    created_at: at(1).toISOString(),
  }
  const item = { id: 41, action: "item_added", created_at: at(0).toISOString() }

  // Runs one check, at the given time, against the rows that are committed so far.
  async function check(
    seconds: number,
    committed: { id: number; action: string; created_at: string }[],
    previous: { cursor: number; seen?: number[]; readAt?: number }
  ) {
    vi.setSystemTime(at(seconds))
    supabase.from
      .mockReturnValueOnce(fakeQuery({ data: { user_id: "u1" } }))
      .mockReturnValueOnce(changeLogTable(committed) as never)
    return getTripChanges(TRIP, previous.cursor, previous.seen, previous.readAt)
  }

  it("delivers entry 41 even though 42 was seen first", async () => {
    const first = await check(5, [expense], { cursor: 40, seen: [] })
    expect(first).toMatchObject({
      ok: true,
      data: { cursor: 42, seen: [42], readAt: ms(5), expenses: ["expense"] },
    })
    expect(listItems).not.toHaveBeenCalled()

    // Item 41 commits after the page's cursor moved to 42.
    const second = await check(10, [expense, item], {
      cursor: 42,
      seen: [42],
      readAt: ms(5),
    })
    expect(second).toMatchObject({
      ok: true,
      data: { cursor: 42, seen: [42, 41], readAt: ms(10), items: ["item"] },
    })
    expect(listChangeLog).toHaveBeenLastCalledWith(TRIP, [41])
    expect(listExpenses).toHaveBeenCalledOnce()

    // The next check does not report either entry again.
    expect(
      await check(15, [expense, item], {
        cursor: 42,
        seen: [42, 41],
        readAt: ms(10),
      })
    ).toEqual({
      ok: true,
      data: { cursor: 42, seen: [42, 41], readAt: ms(15) },
    })
    expect(listItems).toHaveBeenCalledOnce()
  })

  it("delivers entry 41 after a long gap between checks, such as a tab in the background", async () => {
    const first = await check(5, [expense], { cursor: 40, seen: [] })
    expect(first).toMatchObject({
      ok: true,
      data: { cursor: 42, readAt: ms(5) },
    })

    // Item 41 commits at 20 s, but the page does not check again until 5 minutes later.
    const second = await check(300, [expense, item], {
      cursor: 42,
      seen: [42],
      readAt: ms(5),
    })

    expect(second).toMatchObject({
      ok: true,
      data: { cursor: 42, items: ["item"] },
    })
    expect(listChangeLog).toHaveBeenLastCalledWith(TRIP, [41])
  })

  it("delivers entry 41 after a gap of hours, such as a sleeping laptop", async () => {
    const result = await check(4 * 3_600, [expense, item], {
      cursor: 42,
      seen: [42],
      readAt: ms(5),
    })

    expect(result).toMatchObject({
      ok: true,
      data: { cursor: 42, seen: [], items: ["item"] },
    })
    expect(listChangeLog).toHaveBeenLastCalledWith(TRIP, [41])
  })

  it("stops re-reading an entry once it is older than the window", async () => {
    const result = await check(32, [expense], { cursor: 42, seen: [] })

    expect(result).toEqual({
      ok: true,
      data: { cursor: 42, seen: [], readAt: ms(32) },
    })
  })

  it("does not send the first check's recent entries as changes", async () => {
    // The page was rendered with cursor 42 at 5 s; entry 41 had committed by then.
    const result = await check(10, [expense, item], { cursor: 42 })

    expect(result).toEqual({
      ok: true,
      data: { cursor: 42, seen: [42, 41], readAt: ms(10) },
    })
    expect(listChangeLog).not.toHaveBeenCalled()
  })
})
