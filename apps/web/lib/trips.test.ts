import { beforeEach, describe, expect, it, vi } from "vitest"

import { addCityPhoto } from "@/lib/city-photos"
import { createClient } from "@/lib/supabase/server"
import {
  fakeQuery,
  fakeSupabase,
  type FakeSupabase,
} from "@/lib/testing/fake-supabase"

import {
  createTrip,
  deleteTrip,
  getTrip,
  leaveTrip,
  listMyTrips,
} from "./trips"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/lib/city-photos", () => ({ addCityPhoto: vi.fn() }))
// Runs the work scheduled for after the response straight away, so the tests can see it.
vi.mock("next/server", () => ({ after: (task: () => unknown) => task() }))

const TRIP = "10000000-0000-0000-0000-000000000001"
let supabase: FakeSupabase

const overviewRow = {
  id: TRIP,
  title: null,
  city: "Istanbul",
  country: "Türkiye",
  destination_id: 5,
  image_url: null,
  image_credit: null,
  image_source_url: null,
  start_date: "2027-01-10",
  end_date: "2027-01-15",
  status: "planning",
  organizer_id: "u1",
  member_count: 2,
  item_count: 3,
}

const summary = {
  id: TRIP,
  title: null,
  city: "Istanbul",
  country: "Türkiye",
  imageUrl: null,
  imageCredit: null,
  imageSourceUrl: null,
  startDate: "2027-01-10",
  endDate: "2027-01-15",
  status: "planning",
  organizerId: "u1",
  memberCount: 2,
  itemCount: 3,
}

beforeEach(() => {
  vi.mocked(addCityPhoto).mockClear()
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
})

function logIn() {
  supabase.auth.getUser.mockResolvedValue({
    data: { user: { id: "u1" } },
    error: null,
  })
}

describe("createTrip", () => {
  const valid = {
    destinationId: 5,
    startDate: "2027-01-10",
    endDate: "2027-01-15",
  }

  it("creates the trip and returns its id", async () => {
    supabase.rpc.mockResolvedValue({ data: TRIP, error: null })

    expect(await createTrip({ ...valid, title: "  Family trip " })).toEqual({
      ok: true,
      data: { id: TRIP },
    })
    expect(supabase.rpc).toHaveBeenCalledWith("create_trip", {
      p_destination_id: 5,
      p_start_date: "2027-01-10",
      p_end_date: "2027-01-15",
      p_title: "Family trip",
    })
    expect(addCityPhoto).toHaveBeenCalledWith(5)
  })

  it("sends no title when it is left blank", async () => {
    supabase.rpc.mockResolvedValue({ data: TRIP, error: null })

    await createTrip(valid)

    expect(supabase.rpc).toHaveBeenCalledWith(
      "create_trip",
      expect.objectContaining({ p_title: undefined })
    )
  })

  it.each([
    [{ ...valid, destinationId: 0 }, "Choose a destination from the list."],
    [{ ...valid, destinationId: 1.5 }, "Choose a destination from the list."],
    [null, "Choose a destination from the list."],
    [
      { ...valid, startDate: "10/01/2027" },
      "Choose a start date and an end date.",
    ],
    [{ ...valid, endDate: undefined }, "Choose a start date and an end date."],
  ])("rejects invalid input %#", async (input, message) => {
    expect(await createTrip(input as never)).toEqual({
      ok: false,
      error: message,
    })
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it.each([
    [{ code: "42501", message: "Not logged in" }, "You need to log in first."],
    [{ code: "23503", message: "fk" }, "Choose a destination from the list."],
    [
      { code: "23514", message: "The start date cannot be in the past" },
      "The start date cannot be in the past",
    ],
    [
      {
        code: "23514",
        message: 'new row violates check constraint "trips_title_check"',
      },
      "The title can be at most 100 characters.",
    ],
    [
      { code: "XX000", message: "boom" },
      "Something went wrong. Please try again.",
    ],
  ])("explains database error %#", async (error, message) => {
    supabase.rpc.mockResolvedValue({ data: null, error })

    expect(await createTrip(valid)).toEqual({ ok: false, error: message })
    expect(addCityPhoto).not.toHaveBeenCalled()
  })
})

describe("listMyTrips", () => {
  it("asks a visitor to log in", async () => {
    expect(await listMyTrips()).toEqual({
      ok: false,
      error: "You need to log in first.",
    })
  })

  it("lists the user's trips, soonest first", async () => {
    logIn()
    const query = fakeQuery({ data: [overviewRow] })
    supabase.from.mockReturnValueOnce(query)

    expect(await listMyTrips()).toEqual({ ok: true, data: [summary] })
    expect(supabase.from).toHaveBeenCalledWith("trip_overview")
    expect(query.calls).toContainEqual([
      "order",
      ["start_date", { ascending: true }],
    ])
  })

  it("looks up one city's photo at a time", async () => {
    logIn()
    let finishFirst = () => {}
    vi.mocked(addCityPhoto).mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishFirst = resolve))
    )
    supabase.from.mockReturnValueOnce(
      fakeQuery({ data: [overviewRow, { ...overviewRow, destination_id: 8 }] })
    )

    await listMyTrips()
    expect(vi.mocked(addCityPhoto).mock.calls).toEqual([[5]])

    finishFirst()
    await vi.waitFor(() =>
      expect(vi.mocked(addCityPhoto).mock.calls).toEqual([[5], [8]])
    )
  })

  it("looks up the photo of each city without one, once per city", async () => {
    logIn()
    const withPhoto = {
      ...overviewRow,
      destination_id: 7,
      image_url: "https://upload.wikimedia.org/erbil.jpg",
      image_credit: "Jim Gordon, CC BY 2.0",
      image_source_url: "https://commons.wikimedia.org/wiki/File:Erbil.jpg",
    }
    supabase.from.mockReturnValueOnce(
      fakeQuery({ data: [overviewRow, withPhoto, overviewRow] })
    )

    const result = await listMyTrips()

    expect(result.ok && result.data[1]).toMatchObject({
      imageUrl: "https://upload.wikimedia.org/erbil.jpg",
      imageCredit: "Jim Gordon, CC BY 2.0",
      imageSourceUrl: "https://commons.wikimedia.org/wiki/File:Erbil.jpg",
    })
    expect(vi.mocked(addCityPhoto).mock.calls).toEqual([[5]])
  })

  it("passes on database errors", async () => {
    logIn()
    supabase.from.mockReturnValueOnce(
      fakeQuery({ data: null, error: { message: "timeout" } })
    )

    expect(await listMyTrips()).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("getTrip", () => {
  const memberRows = [
    {
      role: "organizer",
      joined_at: "2026-12-01T00:00:00Z",
      profile: { id: "u1", name: "Alice", email: "alice@example.com" },
    },
  ]

  it("asks a visitor to log in", async () => {
    expect(await getTrip(TRIP)).toEqual({
      ok: false,
      error: "You need to log in first.",
    })
  })

  it("says Trip not found for an invalid id", async () => {
    logIn()
    expect(await getTrip("nope")).toEqual({
      ok: false,
      error: "Trip not found",
    })
  })

  it("returns the trip with its members", async () => {
    logIn()
    const members = fakeQuery({ data: memberRows })
    supabase.from
      .mockReturnValueOnce(fakeQuery({ data: overviewRow }))
      .mockReturnValueOnce(members)

    expect(await getTrip(TRIP)).toEqual({
      ok: true,
      data: {
        ...summary,
        members: [
          {
            id: "u1",
            name: "Alice",
            email: "alice@example.com",
            role: "organizer",
            joinedAt: "2026-12-01T00:00:00Z",
          },
        ],
      },
    })
    expect(members.calls).toContainEqual(["eq", ["trip_id", TRIP]])
    expect(addCityPhoto).toHaveBeenCalledWith(5)
  })

  it("does not look up a photo the city already has", async () => {
    logIn()
    const withPhoto = {
      ...overviewRow,
      image_url: "https://upload.wikimedia.org/istanbul.jpg",
    }
    supabase.from
      .mockReturnValueOnce(fakeQuery({ data: withPhoto }))
      .mockReturnValueOnce(fakeQuery({ data: memberRows }))

    await getTrip(TRIP)

    expect(addCityPhoto).not.toHaveBeenCalled()
  })

  it("says Trip not found when the user is not on the trip", async () => {
    logIn()
    supabase.from
      .mockReturnValueOnce(fakeQuery({ data: null }))
      .mockReturnValueOnce(fakeQuery({ data: [] }))

    expect(await getTrip(TRIP)).toEqual({ ok: false, error: "Trip not found" })
  })

  it("passes on an error reading the trip", async () => {
    logIn()
    supabase.from
      .mockReturnValueOnce(fakeQuery({ error: { message: "trip failed" } }))
      .mockReturnValueOnce(fakeQuery({ data: [] }))

    expect(await getTrip(TRIP)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })

  it("passes on an error reading the members", async () => {
    logIn()
    supabase.from
      .mockReturnValueOnce(fakeQuery({ data: overviewRow }))
      .mockReturnValueOnce(fakeQuery({ error: { message: "members failed" } }))

    expect(await getTrip(TRIP)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("deleteTrip", () => {
  it("says Trip not found for an invalid id", async () => {
    expect(await deleteTrip("nope")).toEqual({
      ok: false,
      error: "Trip not found",
    })
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it("deletes the trip via RPC", async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: null })

    expect(await deleteTrip(TRIP)).toEqual({ ok: true, data: null })
    expect(supabase.rpc).toHaveBeenCalledWith("delete_trip", {
      p_trip_id: TRIP,
    })
  })

  it.each([
    [{ code: "P0002", message: "Trip not found" }, "Trip not found"],
    [{ code: "42501", message: "Not logged in" }, "You need to log in first."],
    [
      {
        code: "42501",
        message: "Only the trip organizer can delete this trip",
      },
      "Only the trip organizer can delete this trip.",
    ],
    [
      { code: "PGRST202", message: "Could not find the function" },
      "This action requires pushing the latest database migration to Supabase.",
    ],
    [
      { code: "XX000", message: "boom" },
      "Something went wrong. Please try again.",
    ],
  ])("explains database error %#", async (error, message) => {
    supabase.rpc.mockResolvedValue({ data: null, error })

    expect(await deleteTrip(TRIP)).toEqual({ ok: false, error: message })
  })
})

describe("leaveTrip", () => {
  it("says Trip not found for an invalid id", async () => {
    expect(await leaveTrip("nope")).toEqual({
      ok: false,
      error: "Trip not found",
    })
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it("removes the current member via RPC", async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: null })

    expect(await leaveTrip(TRIP)).toEqual({ ok: true, data: null })
    expect(supabase.rpc).toHaveBeenCalledWith("leave_trip", { p_trip_id: TRIP })
  })

  it.each([
    [{ code: "P0002", message: "Trip not found" }, "Trip not found"],
    [{ code: "42501", message: "Not logged in" }, "You need to log in first."],
    [
      { code: "42501", message: "The trip organizer cannot leave the trip" },
      "The trip organizer cannot leave the trip. Delete the trip instead.",
    ],
    [
      { code: "PGRST202", message: "Could not find the function" },
      "This action requires pushing the latest database migration to Supabase.",
    ],
    [
      { code: "XX000", message: "boom" },
      "Something went wrong. Please try again.",
    ],
  ])("explains database error %#", async (error, message) => {
    supabase.rpc.mockResolvedValue({ data: null, error })

    expect(await leaveTrip(TRIP)).toEqual({ ok: false, error: message })
  })
})
