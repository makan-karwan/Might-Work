import { beforeEach, describe, expect, it } from "vitest"

import {
  fakeQuery,
  fakeSupabase,
  type FakeSupabase,
} from "@/lib/testing/fake-supabase"

import { getUserId, isId, requireTripMember } from "./trip-access"

const TRIP = "10000000-0000-0000-0000-000000000001"
let supabase: FakeSupabase

beforeEach(() => {
  supabase = fakeSupabase()
})

function logInAs(id: string) {
  supabase.auth.getUser.mockResolvedValue({
    data: { user: { id } },
    error: null,
  })
}

describe("isId", () => {
  it.each([TRIP, TRIP.toUpperCase()])("accepts %s", (value) => {
    expect(isId(value)).toBe(true)
  })

  it.each(["", "abc", 42, null, `${TRIP}x`])("rejects %s", (value) => {
    expect(isId(value)).toBe(false)
  })
})

describe("getUserId", () => {
  it("returns null for a visitor", async () => {
    expect(await getUserId(supabase as never)).toBeNull()
  })

  it("returns the logged-in user's id", async () => {
    logInAs("u1")
    expect(await getUserId(supabase as never)).toBe("u1")
  })
})

describe("requireTripMember", () => {
  it("asks a visitor to log in", async () => {
    expect(await requireTripMember(supabase as never, TRIP)).toEqual({
      ok: false,
      error: "You need to log in first.",
    })
  })

  it("says Trip not found for an invalid id without asking the database", async () => {
    logInAs("u1")

    expect(await requireTripMember(supabase as never, "../etc")).toEqual({
      ok: false,
      error: "Trip not found",
    })
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it("says Trip not found when the user is not a member", async () => {
    logInAs("u1")
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await requireTripMember(supabase as never, TRIP)).toEqual({
      ok: false,
      error: "Trip not found",
    })
  })

  it("succeeds for a member", async () => {
    logInAs("u1")
    const query = fakeQuery({ data: { user_id: "u1" } })
    supabase.from.mockReturnValueOnce(query)

    expect(await requireTripMember(supabase as never, TRIP)).toEqual({
      ok: true,
      data: { userId: "u1", tripId: TRIP },
    })
    expect(supabase.from).toHaveBeenCalledWith("trip_members")
    expect(query.calls).toContainEqual(["eq", ["trip_id", TRIP]])
    expect(query.calls).toContainEqual(["eq", ["user_id", "u1"]])
  })

  it("passes on database errors", async () => {
    logInAs("u1")
    supabase.from.mockReturnValueOnce(
      fakeQuery({ data: null, error: { message: "timeout" } })
    )

    expect(await requireTripMember(supabase as never, TRIP)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})
