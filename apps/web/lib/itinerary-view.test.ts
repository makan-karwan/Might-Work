import { describe, expect, it } from "vitest"

import type { ItineraryItem } from "@/lib/itinerary"

import {
  areOverlapsConfirmed,
  EMPTY_DAY_LABEL,
  MAX_NOTE_LENGTH,
  MAX_TEXT_LENGTH,
  MAX_TITLE_LENGTH,
  MAX_URL_LENGTH,
  compareItineraryItems,
  createEmptyDraft,
  draftFromItem,
  findConflictingItemsMap,
  findOverlappingItems,
  formatDayHeading,
  formatDayNumber,
  formatDuration,
  formatOverlapSummary,
  formatTimeRange,
  formatTripDateRange,
  groupItemsByDay,
  isValidIsoDate,
  listTripDates,
  normalizeTimeInput,
  removeItemFromList,
  slotsOverlap,
  upsertItemInList,
  validateItemDraft,
  type ItemDraft,
} from "./itinerary-view"

const TRIP_BOUNDS = { startDate: "2027-01-10", endDate: "2027-01-12" }

function makeItem(overrides: Partial<ItineraryItem> = {}): ItineraryItem {
  return {
    id: "30000000-0000-0000-0000-000000000001",
    tripId: "10000000-0000-0000-0000-000000000001",
    kind: "activity",
    title: "Old town walk",
    date: "2027-01-10",
    startTime: "10:00",
    endTime: "12:00",
    location: "Sultanahmet",
    note: "Meet outside the station",
    url: "https://example.com/walk",
    transportMode: null,
    from: null,
    to: null,
    checkOutDate: null,
    addedBy: { id: "u1", name: "Alice" },
    createdAt: "2026-12-11T10:00:00Z",
    updatedAt: "2026-12-11T10:00:00Z",
    ...overrides,
  }
}

describe("isValidIsoDate", () => {
  it("accepts real ISO calendar dates and rejects invalid ones", () => {
    expect(isValidIsoDate("2027-01-10")).toBe(true)
    expect(isValidIsoDate("2028-02-29")).toBe(true)
    expect(isValidIsoDate("2027-02-29")).toBe(false)
    expect(isValidIsoDate("2027-13-01")).toBe(false)
    expect(isValidIsoDate("not-a-date")).toBe(false)
  })
})

describe("listTripDates", () => {
  it("lists every day between startDate and endDate inclusive", () => {
    expect(listTripDates("2027-01-10", "2027-01-12")).toEqual([
      "2027-01-10",
      "2027-01-11",
      "2027-01-12",
    ])
    expect(listTripDates("2027-01-10", "2027-01-10")).toEqual(["2027-01-10"])
  })

  it("returns an empty list for invalid or reversed dates", () => {
    expect(listTripDates("bad", "2027-01-12")).toEqual([])
    expect(listTripDates("2027-01-10", "bad")).toEqual([])
    expect(listTripDates("2027-01-12", "2027-01-10")).toEqual([])
  })
})

describe("date and time formatting", () => {
  it("formats day headings, day numbers, durations and time ranges", () => {
    expect(formatDayHeading("2027-01-10")).toBe("Sun, 10 Jan 2027")
    expect(formatDayNumber(1)).toBe("01")
    expect(formatDayNumber(12)).toBe("12")
    expect(formatTimeRange("09:00", "10:30")).toBe("09:00 – 10:30")
    expect(formatDuration("09:00", "09:45")).toBe("45m")
    expect(formatDuration("09:00", "11:00")).toBe("2h")
    expect(formatDuration("09:00", "11:30")).toBe("2h 30m")
    expect(formatDuration("12:00", "10:00")).toBe("")
    expect(formatDuration("bad", "10:00")).toBe("")
    expect(EMPTY_DAY_LABEL).toBe("Nothing planned")
  })

  it("normalizes freeform 24-hour and 12-hour time strings", () => {
    expect(normalizeTimeInput("09:30")).toBe("09:30")
    expect(normalizeTimeInput("9:05")).toBe("09:05")
    expect(normalizeTimeInput("23:59")).toBe("23:59")
    expect(normalizeTimeInput("12:00 am")).toBe("00:00")
    expect(normalizeTimeInput("12:30 PM")).toBe("12:30")
    expect(normalizeTimeInput("2:15pm")).toBe("14:15")
    expect(normalizeTimeInput("9:05 AM")).toBe("09:05")
    expect(normalizeTimeInput("0:30 am")).toBeNull()
    expect(normalizeTimeInput("13:00 pm")).toBeNull()
    expect(normalizeTimeInput("24:00")).toBeNull()
    expect(normalizeTimeInput("9:60")).toBeNull()
    expect(normalizeTimeInput("not a time")).toBeNull()
  })

  it("formats single-day, same-month, cross-month and cross-year ranges", () => {
    expect(formatTripDateRange("2027-01-10", "2027-01-10")).toBe("10 Jan 2027")
    expect(formatTripDateRange("2027-01-10", "2027-01-15")).toBe(
      "10–15 Jan 2027"
    )
    expect(formatTripDateRange("2026-11-28", "2026-12-03")).toBe(
      "28 Nov – 3 Dec 2026"
    )
    expect(formatTripDateRange("2026-12-28", "2027-01-03")).toBe(
      "28 Dec 2026 – 3 Jan 2027"
    )
  })
})

describe("compareItineraryItems and groupItemsByDay", () => {
  it("groups items by day, sorts by start time and keeps empty days", () => {
    const late = makeItem({
      id: "i2",
      date: "2027-01-10",
      startTime: "14:00",
      endTime: "16:00",
      title: "Museum",
    })
    const earlyB = makeItem({
      id: "i3",
      date: "2027-01-10",
      startTime: "09:00",
      endTime: "10:00",
      title: "Bazaar",
    })
    const earlyA = makeItem({
      id: "i1",
      date: "2027-01-10",
      startTime: "09:00",
      endTime: "10:00",
      title: "Airport bus",
    })
    const earlyShorter = makeItem({
      id: "i0",
      date: "2027-01-10",
      startTime: "09:00",
      endTime: "09:30",
      title: "Coffee",
    })
    const outsideTrip = makeItem({
      id: "i4",
      date: "2027-01-13",
      startTime: "08:00",
      endTime: "09:00",
      title: "Return flight",
    })

    const days = groupItemsByDay("2027-01-10", "2027-01-12", [
      late,
      earlyB,
      earlyA,
      earlyShorter,
      outsideTrip,
    ])

    expect(
      days.map((day) => [day.dayNumber, day.date, day.items.length])
    ).toEqual([
      [1, "2027-01-10", 4],
      [2, "2027-01-11", 0],
      [3, "2027-01-12", 0],
      [null, "2027-01-13", 1],
    ])
    expect(days[0]!.items.map((item) => item.id)).toEqual([
      "i0",
      "i1",
      "i3",
      "i2",
    ])
    expect(compareItineraryItems(earlyA, outsideTrip)).toBeLessThan(0)
  })
})

describe("draft helpers", () => {
  it("builds an empty draft and converts existing items into editable drafts", () => {
    expect(createEmptyDraft("2027-01-10")).toEqual({
      kind: "activity",
      title: "",
      date: "2027-01-10",
      startTime: "09:00",
      endTime: "10:00",
      location: "",
      note: "",
      url: "",
      transportMode: "flight",
      from: "",
      to: "",
      checkOutDate: "",
    })

    const sparseItem = makeItem({
      location: null,
      note: null,
      url: null,
      transportMode: null,
      from: null,
      to: null,
    })
    expect(draftFromItem(sparseItem)).toMatchObject({
      location: "",
      note: "",
      url: "",
      transportMode: "flight",
      from: "",
      to: "",
    })

    const transportItem = makeItem({
      kind: "transport",
      transportMode: "train",
      from: "Erbil",
      to: "Istanbul",
    })
    expect(draftFromItem(transportItem)).toMatchObject({
      kind: "transport",
      transportMode: "train",
      from: "Erbil",
      to: "Istanbul",
    })
  })
})

describe("check-out date (US-09)", () => {
  const hotel: ItemDraft = {
    ...createEmptyDraft("2027-01-10"),
    kind: "lodging",
    title: "Hotel",
    checkOutDate: "2027-01-12",
  }

  it.each(["2027-01-10", "2027-01-12"])(
    "accepts %s, from check-in to the last day",
    (date) => {
      const result = validateItemDraft(
        { ...hotel, checkOutDate: date },
        TRIP_BOUNDS
      )

      expect(result.ok && result.data.checkOutDate).toBe(date)
    }
  )

  it.each([
    ["", "Choose a check-out date."],
    ["2027-02-30", "Choose a check-out date."],
    [
      "2027-01-13",
      "The check-out date must be within the trip dates (2027-01-10 to 2027-01-12).",
    ],
  ])("refuses %j", (checkOutDate, error) => {
    expect(validateItemDraft({ ...hotel, checkOutDate }, TRIP_BOUNDS)).toEqual({
      ok: false,
      error,
    })
  })

  it("refuses a check-out before the check-in", () => {
    const draft = { ...hotel, date: "2027-01-11", checkOutDate: "2027-01-10" }

    expect(validateItemDraft(draft, TRIP_BOUNDS)).toEqual({
      ok: false,
      error: "The check-out date cannot be before the check-in date.",
    })
  })

  it("is filled in when lodging is edited", () => {
    const item = makeItem({ kind: "lodging", checkOutDate: "2027-01-12" })

    expect(draftFromItem(item).checkOutDate).toBe("2027-01-12")
  })
})

describe("notes and links in the form (US-14)", () => {
  const draft = draftFromItem(makeItem())

  it("keeps a changed note and link", () => {
    const result = validateItemDraft(
      { ...draft, note: "Bring tickets", url: "https://example.org/new" },
      TRIP_BOUNDS
    )

    expect(result.ok && result.data).toMatchObject({
      note: "Bring tickets",
      url: "https://example.org/new",
    })
  })

  it("removes a note and link that were cleared", () => {
    const result = validateItemDraft(
      { ...draft, note: "  ", url: "" },
      TRIP_BOUNDS
    )

    expect(result.ok && result.data.note).toBeUndefined()
    expect(result.ok && result.data.url).toBeUndefined()
  })

  it("refuses an incomplete link", () => {
    expect(
      validateItemDraft({ ...draft, url: "https:example.org" }, TRIP_BOUNDS)
    ).toEqual({
      ok: false,
      error: "Enter a full web link, such as https://example.com.",
    })
  })
})

describe("validateItemDraft", () => {
  const validActivity: ItemDraft = {
    kind: "activity",
    title: " Blue Mosque visit ",
    date: "2027-01-10",
    startTime: "10:00",
    endTime: "12:00",
    location: " Sultanahmet ",
    note: " Bring a scarf ",
    url: "https://example.com/mosque",
    transportMode: "flight",
    from: "ignored",
    to: "ignored",
    checkOutDate: "ignored",
  }

  it("validates activity and lodging drafts and omits transport fields", () => {
    expect(validateItemDraft(validActivity, TRIP_BOUNDS)).toEqual({
      ok: true,
      data: {
        kind: "activity",
        title: "Blue Mosque visit",
        date: "2027-01-10",
        startTime: "10:00",
        endTime: "12:00",
        location: "Sultanahmet",
        note: "Bring a scarf",
        url: "https://example.com/mosque",
      },
    })

    expect(
      validateItemDraft(
        {
          ...validActivity,
          kind: "lodging",
          location: "  ",
          note: "",
          url: "",
          checkOutDate: "2027-01-11",
        },
        TRIP_BOUNDS
      )
    ).toEqual({
      ok: true,
      data: {
        kind: "lodging",
        title: "Blue Mosque visit",
        date: "2027-01-10",
        startTime: "10:00",
        endTime: "12:00",
        location: undefined,
        note: undefined,
        url: undefined,
        checkOutDate: "2027-01-11",
      },
    })
  })

  it("accepts a note and a web link of exactly the longest length (US-14)", () => {
    const note = "x".repeat(MAX_NOTE_LENGTH)
    const url = "https://example.com/".padEnd(MAX_URL_LENGTH, "x")

    // Spaces around them do not count, because they are not saved.
    const draft = { ...validActivity, note: ` ${note}\n`, url: ` ${url} ` }
    expect(validateItemDraft(draft, TRIP_BOUNDS)).toEqual({
      ok: true,
      data: expect.objectContaining({ note, url }),
    })
  })

  it("validates transport drafts with mode, departure and arrival", () => {
    expect(
      validateItemDraft(
        {
          ...validActivity,
          kind: "transport",
          transportMode: "flight",
          from: " Erbil ",
          to: " Istanbul ",
        },
        TRIP_BOUNDS
      )
    ).toEqual({
      ok: true,
      data: {
        kind: "transport",
        title: "Blue Mosque visit",
        date: "2027-01-10",
        startTime: "10:00",
        endTime: "12:00",
        location: "Sultanahmet",
        note: "Bring a scarf",
        url: "https://example.com/mosque",
        transportMode: "flight",
        from: "Erbil",
        to: "Istanbul",
      },
    })
  })

  it.each([
    [
      { ...validActivity, kind: "party" as never },
      "Choose transport, lodging or activity.",
    ],
    [
      { ...validActivity, title: "   " },
      `Enter a title (up to ${MAX_TITLE_LENGTH} characters).`,
    ],
    [
      { ...validActivity, title: "x".repeat(MAX_TITLE_LENGTH + 1) },
      `Enter a title (up to ${MAX_TITLE_LENGTH} characters).`,
    ],
    [{ ...validActivity, date: "2027-02-30" }, "Choose a valid date."],
    [
      { ...validActivity, date: "2027-01-09" },
      "The date must be within the trip dates (2027-01-10 to 2027-01-12).",
    ],
    [
      { ...validActivity, date: "2027-01-13" },
      "The date must be within the trip dates (2027-01-10 to 2027-01-12).",
    ],
    [
      { ...validActivity, startTime: "bad" },
      "Enter a valid start time and end time (e.g. 09:30 or 2:30 pm).",
    ],
    [
      { ...validActivity, endTime: "24:00" },
      "Enter a valid start time and end time (e.g. 09:30 or 2:30 pm).",
    ],
    [
      { ...validActivity, startTime: "12:00", endTime: "12:00" },
      "The end time must be after the start time.",
    ],
    [
      { ...validActivity, startTime: "13:00", endTime: "12:00" },
      "The end time must be after the start time.",
    ],
    [
      { ...validActivity, location: "x".repeat(MAX_TEXT_LENGTH + 1) },
      "The location is too long.",
    ],
    [
      { ...validActivity, note: "x".repeat(MAX_NOTE_LENGTH + 1) },
      "The note is too long.",
    ],
    [
      {
        ...validActivity,
        url: "https://example.com/".padEnd(MAX_URL_LENGTH + 1, "x"),
      },
      "The web link is too long.",
    ],
    [
      { ...validActivity, url: "javascript:alert(1)" },
      "Enter a full web link, such as https://example.com.",
    ],
    [
      { ...validActivity, kind: "transport", transportMode: "rocket" as never },
      "Choose the form of transport.",
    ],
    [
      { ...validActivity, kind: "transport", from: " ", to: "Istanbul" },
      "Enter where you are leaving from and where you are going.",
    ],
    [
      { ...validActivity, kind: "transport", from: "Erbil", to: " " },
      "Enter where you are leaving from and where you are going.",
    ],
    [
      {
        ...validActivity,
        kind: "transport",
        from: "x".repeat(MAX_TEXT_LENGTH + 1),
        to: "Istanbul",
      },
      "Enter where you are leaving from and where you are going.",
    ],
    [
      {
        ...validActivity,
        kind: "transport",
        from: "Erbil",
        to: "x".repeat(MAX_TEXT_LENGTH + 1),
      },
      "Enter where you are leaving from and where you are going.",
    ],
  ])("rejects invalid draft %#", (draft, expectedError) => {
    expect(validateItemDraft(draft as ItemDraft, TRIP_BOUNDS)).toEqual({
      ok: false,
      error: expectedError,
    })
  })
})

describe("list mutation helpers", () => {
  it("upserts items in chronological order and removes deleted items", () => {
    const first = makeItem({ id: "i1", startTime: "11:00", endTime: "12:00" })
    const second = makeItem({ id: "i2", startTime: "09:00", endTime: "10:00" })

    const added = upsertItemInList([first], second)
    expect(added.map((item) => item.id)).toEqual(["i2", "i1"])

    const updatedFirst = makeItem({
      id: "i1",
      startTime: "08:00",
      endTime: "08:30",
      title: "Updated",
    })
    const replaced = upsertItemInList(added, updatedFirst)
    expect(replaced.map((item) => item.id)).toEqual(["i1", "i2"])
    expect(replaced[0]!.title).toBe("Updated")

    expect(removeItemFromList(replaced, "i1").map((item) => item.id)).toEqual([
      "i2",
    ])
  })
})

describe("confirming overlaps with Save anyway (US-13)", () => {
  const museum = makeItem({ id: "museum" })
  const lunch = makeItem({ id: "lunch" })

  it("needs no confirmation without overlaps", () => {
    expect(areOverlapsConfirmed([], [])).toBe(true)
  })

  it("asks first, and saves once the member was warned", () => {
    expect(areOverlapsConfirmed([museum], [])).toBe(false)
    expect(areOverlapsConfirmed([museum], ["museum"])).toBe(true)
  })

  it("asks again when another member adds a new overlap after the warning", () => {
    expect(areOverlapsConfirmed([museum, lunch], ["museum"])).toBe(false)
    expect(areOverlapsConfirmed([museum, lunch], ["museum", "lunch"])).toBe(
      true
    )
  })

  it("does not ask again when an overlap is gone", () => {
    expect(areOverlapsConfirmed([museum], ["museum", "lunch"])).toBe(true)
  })
})

describe("overlap detection (US-13)", () => {
  it("detects same-day overlaps while allowing touching boundaries and different days", () => {
    const base = { date: "2027-01-10", startTime: "10:00", endTime: "12:00" }

    // Partial, contained and identical overlaps on the same day.
    expect(
      slotsOverlap(base, {
        date: "2027-01-10",
        startTime: "11:00",
        endTime: "13:00",
      })
    ).toBe(true)
    expect(
      slotsOverlap(base, {
        date: "2027-01-10",
        startTime: "10:30",
        endTime: "11:30",
      })
    ).toBe(true)
    expect(slotsOverlap(base, base)).toBe(true)

    // Back-to-back touching slots and different dates do not overlap.
    expect(
      slotsOverlap(base, {
        date: "2027-01-10",
        startTime: "12:00",
        endTime: "14:00",
      })
    ).toBe(false)
    expect(
      slotsOverlap(base, {
        date: "2027-01-10",
        startTime: "08:00",
        endTime: "10:00",
      })
    ).toBe(false)
    expect(
      slotsOverlap(base, {
        date: "2027-01-11",
        startTime: "11:00",
        endTime: "13:00",
      })
    ).toBe(false)
  })

  it("finds overlapping items sorted by time and ignores excluded or invalid candidates", () => {
    const morning = makeItem({
      id: "i1",
      title: "Museum",
      date: "2027-01-10",
      startTime: "10:00",
      endTime: "12:00",
    })
    const touching = makeItem({
      id: "i2",
      title: "Lunch",
      date: "2027-01-10",
      startTime: "13:00",
      endTime: "14:00",
    })
    const lateOverlap = makeItem({
      id: "i3",
      title: "Ferry",
      date: "2027-01-10",
      startTime: "11:30",
      endTime: "14:00",
    })
    const items = [lateOverlap, touching, morning]

    const matches = findOverlappingItems(
      { date: "2027-01-10", startTime: "11:00", endTime: "13:00" },
      items
    )
    expect(matches.map((item) => item.id)).toEqual(["i1", "i3"])

    // Excludes the item currently being edited so it does not clash with itself.
    expect(
      findOverlappingItems(
        { date: "2027-01-10", startTime: "10:00", endTime: "12:00" },
        items,
        "i1"
      ).map((item) => item.id)
    ).toEqual(["i3"])

    // Returns no clashes when the candidate date or time slot is not valid yet.
    expect(
      findOverlappingItems(
        { date: "invalid", startTime: "10:00", endTime: "12:00" },
        items
      )
    ).toEqual([])
    expect(
      findOverlappingItems(
        { date: "2027-01-10", startTime: "bad", endTime: "12:00" },
        items
      )
    ).toEqual([])
    expect(
      findOverlappingItems(
        { date: "2027-01-10", startTime: "12:00", endTime: "10:00" },
        items
      )
    ).toEqual([])
  })

  it("maps every conflicting item to its clashes and formats readable summaries", () => {
    const a = makeItem({
      id: "a",
      title: "Museum",
      startTime: "10:00",
      endTime: "12:00",
    })
    const b = makeItem({
      id: "b",
      title: "Walking tour",
      startTime: "11:00",
      endTime: "13:00",
    })
    const c = makeItem({
      id: "c",
      title: "Dinner",
      startTime: "18:00",
      endTime: "20:00",
    })

    const map = findConflictingItemsMap([a, b, c])
    expect(map.get("a")?.map((item) => item.id)).toEqual(["b"])
    expect(map.get("b")?.map((item) => item.id)).toEqual(["a"])
    expect(map.has("c")).toBe(false)
    expect(formatOverlapSummary([a, b])).toBe(
      '"Museum" (10:00 – 12:00), "Walking tour" (11:00 – 13:00)'
    )
  })
})
