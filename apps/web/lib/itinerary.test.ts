import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "@/lib/supabase/server"
import {
  fakeQuery,
  fakeSupabase,
  type FakeSupabase,
} from "@/lib/testing/fake-supabase"

import {
  addItem,
  deleteItem,
  listItems,
  updateItem,
  type ItemInput,
} from "./itinerary"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

const TRIP = "10000000-0000-0000-0000-000000000001"
const ITEM = "30000000-0000-0000-0000-000000000001"
const VERSION = "2026-12-11T10:00:00Z"
let supabase: FakeSupabase

beforeEach(() => {
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
  supabase.auth.getUser.mockResolvedValue({
    data: { user: { id: "u1" } },
    error: null,
  })
})

const flight: ItemInput = {
  kind: "transport",
  title: " Flight to Istanbul ",
  date: "2027-01-10",
  startTime: "06:00",
  endTime: "08:30",
  note: "  ",
  url: "https://airline.example/booking",
  transportMode: "flight",
  from: "Erbil",
  to: "Istanbul",
}

const flightRow = {
  id: ITEM,
  trip_id: TRIP,
  kind: "transport",
  title: "Flight to Istanbul",
  item_date: "2027-01-10",
  start_time: "06:00:00",
  end_time: "08:30:00",
  location: null,
  note: null,
  url: "https://airline.example/booking",
  transport_mode: "flight",
  depart_from: "Erbil",
  arrive_at: "Istanbul",
  check_out_date: null,
  created_at: "2026-12-11T10:00:00Z",
  updated_at: "2026-12-11T10:00:00Z",
  creator: { id: "u1", name: "Alice" },
}

const flightItem = {
  id: ITEM,
  tripId: TRIP,
  kind: "transport",
  title: "Flight to Istanbul",
  date: "2027-01-10",
  startTime: "06:00",
  endTime: "08:30",
  location: null,
  note: null,
  url: "https://airline.example/booking",
  transportMode: "flight",
  from: "Erbil",
  to: "Istanbul",
  checkOutDate: null,
  addedBy: { id: "u1", name: "Alice" },
  createdAt: "2026-12-11T10:00:00Z",
  updatedAt: "2026-12-11T10:00:00Z",
}

const flightValues = {
  kind: "transport",
  title: "Flight to Istanbul",
  item_date: "2027-01-10",
  start_time: "06:00",
  end_time: "08:30",
  location: null,
  note: null,
  url: "https://airline.example/booking",
  transport_mode: "flight",
  depart_from: "Erbil",
  arrive_at: "Istanbul",
  check_out_date: null,
}

const hotel: ItemInput = {
  kind: "lodging",
  title: "Hotel",
  date: "2027-01-10",
  startTime: "14:00",
  endTime: "15:00",
  checkOutDate: "2027-01-12",
}

function asMember() {
  supabase.from.mockReturnValueOnce(fakeQuery({ data: { user_id: "u1" } }))
}

describe("addItem", () => {
  it("adds a transport item with its route", async () => {
    asMember()
    const insert = fakeQuery({ data: flightRow })
    supabase.from.mockReturnValueOnce(insert)

    expect(await addItem(TRIP, flight)).toEqual({ ok: true, data: flightItem })
    expect(insert.calls).toContainEqual([
      "insert",
      [{ ...flightValues, trip_id: TRIP }],
    ])
  })

  it("saves the check-out date of lodging, and gives it back (US-09)", async () => {
    asMember()
    const insert = fakeQuery({
      data: { ...flightRow, kind: "lodging", check_out_date: "2027-01-12" },
    })
    supabase.from.mockReturnValueOnce(insert)

    const result = await addItem(TRIP, hotel)

    expect(insert.calls[0]).toEqual([
      "insert",
      [
        expect.objectContaining({
          kind: "lodging",
          check_out_date: "2027-01-12",
        }),
      ],
    ])
    expect(result.ok && result.data.checkOutDate).toBe("2027-01-12")
  })

  it("drops a check-out date from other kinds of item", async () => {
    asMember()
    const insert = fakeQuery({ data: flightRow })
    supabase.from.mockReturnValueOnce(insert)

    await addItem(TRIP, { ...flight, checkOutDate: "2027-01-12" })

    expect(insert.calls[0]).toEqual([
      "insert",
      [{ ...flightValues, trip_id: TRIP }],
    ])
  })

  it("drops transport details from other kinds of item", async () => {
    asMember()
    const insert = fakeQuery({ data: { ...flightRow, kind: "activity" } })
    supabase.from.mockReturnValueOnce(insert)

    await addItem(TRIP, { ...flight, kind: "activity", location: " Old town " })

    expect(insert.calls[0]).toEqual([
      "insert",
      [
        {
          ...flightValues,
          kind: "activity",
          location: "Old town",
          transport_mode: null,
          depart_from: null,
          arrive_at: null,
          trip_id: TRIP,
        },
      ],
    ])
  })

  it.each([
    [{ ...flight, kind: "party" }, "Choose transport, lodging or activity."],
    [{ ...hotel, checkOutDate: undefined }, "Choose a check-out date."],
    [{ ...hotel, checkOutDate: "Friday" }, "Choose a check-out date."],
    [
      { ...hotel, checkOutDate: "2027-01-09" },
      "The check-out date cannot be before the check-in date.",
    ],
    [null, "Choose transport, lodging or activity."],
    [{ ...flight, title: "" }, "Enter a title (up to 200 characters)."],
    [
      { ...flight, title: "x".repeat(201) },
      "Enter a title (up to 200 characters).",
    ],
    [{ ...flight, date: "tomorrow" }, "Choose a date."],
    [{ ...flight, startTime: "6am" }, "Choose a start time and an end time."],
    [{ ...flight, endTime: "24:00" }, "Choose a start time and an end time."],
    [
      { ...flight, endTime: "06:00" },
      "The end time must be after the start time.",
    ],
    [
      { ...flight, endTime: "05:00" },
      "The end time must be after the start time.",
    ],
    [{ ...flight, location: "x".repeat(201) }, "The location is too long."],
    [{ ...flight, note: "x".repeat(2001) }, "The note is too long."],
    [
      { ...flight, url: `https://example.com/${"x".repeat(2040)}` },
      "The web link is too long.",
    ],
    [
      { ...flight, url: "javascript:alert(1)" },
      "Enter a full web link, such as https://example.com.",
    ],
    [
      { ...flight, url: "not a link" },
      "Enter a full web link, such as https://example.com.",
    ],
    [
      { ...flight, url: "https:example.org" },
      "Enter a full web link, such as https://example.com.",
    ],
    [{ ...flight, transportMode: "rocket" }, "Choose the form of transport."],
    [
      { ...flight, from: " " },
      "Enter where you are leaving from and where you are going.",
    ],
    [
      { ...flight, to: undefined },
      "Enter where you are leaving from and where you are going.",
    ],
    [
      { ...flight, to: "x".repeat(201) },
      "Enter where you are leaving from and where you are going.",
    ],
    [
      { ...flight, from: "x".repeat(201) },
      "Enter where you are leaving from and where you are going.",
    ],
  ])("rejects invalid input %#", async (input, message) => {
    expect(await addItem(TRIP, input as never)).toEqual({
      ok: false,
      error: message,
    })
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it("says Trip not found for a trip the user is not on", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await addItem(TRIP, flight)).toEqual({
      ok: false,
      error: "Trip not found",
    })
  })

  it("shows the database's message for a date outside the trip", async () => {
    asMember()
    const message =
      "The date must be within the trip dates (2027-01-10 to 2027-01-15)"
    supabase.from.mockReturnValueOnce(
      fakeQuery({ error: { code: "23514", message } })
    )

    expect(await addItem(TRIP, flight)).toEqual({ ok: false, error: message })
  })

  it.each([
    {
      code: "23514",
      message:
        'new row violates check constraint "itinerary_items_title_check"',
    },
    { code: "XX000", message: "permission denied for table itinerary_items" },
  ])("hides other database errors %#", async (error) => {
    asMember()
    supabase.from.mockReturnValueOnce(fakeQuery({ error }))

    expect(await addItem(TRIP, flight)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("updateItem", () => {
  it("saves the new details", async () => {
    const update = fakeQuery({ data: flightRow })
    supabase.from.mockReturnValueOnce(update)

    expect(await updateItem(ITEM, flight, VERSION)).toEqual({
      ok: true,
      data: flightItem,
    })
    expect(update.calls).toContainEqual(["update", [flightValues]])
    expect(update.calls).toContainEqual(["eq", ["id", ITEM]])
  })

  it.each([
    ["changes", "Gate B4", "https://airline.example/check-in"],
    ["removes", null, null],
  ])("%s the note and link (US-14)", async (_action, note, url) => {
    const update = fakeQuery({ data: { ...flightRow, note, url } })
    supabase.from.mockReturnValueOnce(update)

    const input = { ...flight, note: note ?? undefined, url: url ?? undefined }
    const result = await updateItem(ITEM, input, VERSION)

    expect(update.calls).toContainEqual([
      "update",
      [{ ...flightValues, note, url }],
    ])
    expect(result.ok && [result.data.note, result.data.url]).toEqual([
      note,
      url,
    ])
  })

  it("does not overwrite what another member saved in the meantime", async () => {
    const update = fakeQuery({ data: null })
    supabase.from.mockReturnValueOnce(update)
    supabase.from.mockReturnValueOnce(fakeQuery({ data: { id: ITEM } }))

    expect(await updateItem(ITEM, flight, VERSION)).toEqual({
      ok: false,
      error:
        "Another member just changed this item. Save again to see their changes.",
    })
    expect(update.calls).toContainEqual(["eq", ["updated_at", VERSION]])
  })

  it("says Item not found for an invalid id", async () => {
    expect(await updateItem("x", flight, VERSION)).toEqual({
      ok: false,
      error: "Item not found",
    })
  })

  it("checks the input before saving", async () => {
    expect(await updateItem(ITEM, { ...flight, title: "" }, VERSION)).toEqual({
      ok: false,
      error: "Enter a title (up to 200 characters).",
    })
  })

  it("says Item not found when the item is not on the user's trips", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await updateItem(ITEM, flight, VERSION)).toEqual({
      ok: false,
      error: "Item not found",
    })
  })

  it("says Item not found when the change is refused", async () => {
    supabase.from.mockReturnValueOnce(
      fakeQuery({ error: { code: "42501", message: "denied" } })
    )

    expect(await updateItem(ITEM, flight, VERSION)).toEqual({
      ok: false,
      error: "Item not found",
    })
  })
})

describe("deleteItem", () => {
  it("deletes the item", async () => {
    const del = fakeQuery({ data: { id: ITEM } })
    supabase.from.mockReturnValueOnce(del)

    expect(await deleteItem(ITEM)).toEqual({ ok: true, data: null })
    expect(del.calls).toContainEqual(["delete", []])
    expect(del.calls).toContainEqual(["eq", ["id", ITEM]])
  })

  it("says Item not found for an invalid id", async () => {
    expect(await deleteItem("x")).toEqual({
      ok: false,
      error: "Item not found",
    })
  })

  it("says Item not found when nothing was deleted", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await deleteItem(ITEM)).toEqual({
      ok: false,
      error: "Item not found",
    })
  })

  it("passes on database errors", async () => {
    supabase.from.mockReturnValueOnce(
      fakeQuery({ error: { message: "timeout" } })
    )

    expect(await deleteItem(ITEM)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("listItems", () => {
  it("lists the trip's items by date and start time", async () => {
    asMember()
    const list = fakeQuery({ data: [flightRow] })
    supabase.from.mockReturnValueOnce(list)

    expect(await listItems(TRIP)).toEqual({ ok: true, data: [flightItem] })
    expect(list.calls).toContainEqual(["eq", ["trip_id", TRIP]])
    expect(list.calls).toContainEqual([
      "order",
      ["item_date", { ascending: true }],
    ])
    expect(list.calls).toContainEqual([
      "order",
      ["start_time", { ascending: true }],
    ])
  })

  it("says Trip not found for a trip the user is not on", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await listItems(TRIP)).toEqual({
      ok: false,
      error: "Trip not found",
    })
  })

  it("passes on database errors", async () => {
    asMember()
    supabase.from.mockReturnValueOnce(
      fakeQuery({ error: { message: "timeout" } })
    )

    expect(await listItems(TRIP)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})
