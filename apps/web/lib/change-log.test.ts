import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "@/lib/supabase/server"
import {
  fakeQuery,
  fakeSupabase,
  type FakeSupabase,
} from "@/lib/testing/fake-supabase"

import { listChangeLog } from "./change-log"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

const TRIP = "10000000-0000-0000-0000-000000000001"
let supabase: FakeSupabase

beforeEach(() => {
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
  supabase.auth.getUser.mockResolvedValue({
    data: { user: { id: "u1" } },
    error: null,
  })
})

// The first query checks membership; the second reads the log.
function memberThen(logResult: Parameters<typeof fakeQuery>[0]) {
  const log = fakeQuery(logResult)
  supabase.from
    .mockReturnValueOnce(fakeQuery({ data: { user_id: "u1" } }))
    .mockReturnValueOnce(log)
  return log
}

describe("listChangeLog", () => {
  it("returns the entries, newest first, with the person's name", async () => {
    const log = memberThen({
      data: [
        {
          id: 2,
          action: "item_added",
          summary: "added Museum",
          item_id: "i1",
          item_title: "Museum",
          created_at: "2026-12-11T10:00:00Z",
          user: { name: "Bob" },
        },
        {
          id: 1,
          action: "trip_created",
          summary: "created the trip to Erbil",
          item_id: TRIP,
          item_title: "Erbil",
          created_at: "2026-12-10T09:00:00Z",
          user: null,
        },
      ],
    })

    const result = await listChangeLog(TRIP)

    expect(result).toEqual({
      ok: true,
      data: [
        {
          id: 2,
          action: "item_added",
          summary: "added Museum",
          itemId: "i1",
          itemTitle: "Museum",
          userName: "Bob",
          createdAt: "2026-12-11T10:00:00Z",
        },
        {
          id: 1,
          action: "trip_created",
          summary: "created the trip to Erbil",
          itemId: TRIP,
          itemTitle: "Erbil",
          userName: null,
          createdAt: "2026-12-10T09:00:00Z",
        },
      ],
    })
    expect(supabase.from).toHaveBeenLastCalledWith("change_log")
    expect(log.calls).toContainEqual([
      "select",
      [expect.stringContaining("item_title")],
    ])
    expect(log.calls).toContainEqual(["eq", ["trip_id", TRIP]])
    expect(log.calls).toContainEqual([
      "order",
      ["created_at", { ascending: false }],
    ])
  })

  it("returns only the entries with the given ids", async () => {
    const log = memberThen({ data: [] })

    expect(await listChangeLog(TRIP, [41, 43])).toEqual({ ok: true, data: [] })
    expect(log.calls).toContainEqual(["in", ["id", [41, 43]]])
  })

  it("says Trip not found for a trip the user is not on", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await listChangeLog(TRIP)).toEqual({
      ok: false,
      error: "Trip not found",
    })
  })

  it("passes on database errors", async () => {
    memberThen({ data: null, error: { message: "timeout" } })

    expect(await listChangeLog(TRIP)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})
