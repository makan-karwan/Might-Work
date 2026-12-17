import { describe, expect, it, vi } from "vitest"

import {
  earliestStartDate,
  formatDateRange,
  formatInstantDate,
  formatLongDate,
  isoToLocalDate,
  localDateToIso,
  tripLengthInDays,
} from "./dates"

describe("earliestStartDate", () => {
  it("is the person's date when they are already in tomorrow", () => {
    vi.stubEnv("TZ", "Asia/Baghdad")

    expect(earliestStartDate(new Date("2026-12-12T22:30:00Z"))).toBe(
      "2026-12-13"
    )
  })

  it("is the database's (UTC) date when the person is still in yesterday", () => {
    vi.stubEnv("TZ", "America/New_York")

    expect(earliestStartDate(new Date("2026-12-13T02:00:00Z"))).toBe(
      "2026-12-13"
    )
  })

  it("uses the current time when none is given", () => {
    expect(earliestStartDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe("localDateToIso and isoToLocalDate", () => {
  it("pads the month and day", () => {
    expect(localDateToIso(new Date(2027, 0, 5))).toBe("2027-01-05")
  })

  it("gives the local date, even late at night", () => {
    expect(localDateToIso(new Date(2026, 11, 12, 23, 30))).toBe("2026-12-12")
  })

  it("turns a date into the calendar's local midnight and back", () => {
    const date = isoToLocalDate("2027-03-09")

    expect(date?.getFullYear()).toBe(2027)
    expect(date?.getMonth()).toBe(2)
    expect(date?.getDate()).toBe(9)
    expect(localDateToIso(date!)).toBe("2027-03-09")
  })

  it.each(["", "2027-3-9", "09/03/2027", "2027-02-30", "2027-13-01"])(
    "rejects %j",
    (value) => {
      expect(isoToLocalDate(value)).toBeUndefined()
    }
  )
})

describe("formatting", () => {
  it("writes one date out in full", () => {
    expect(formatLongDate("2026-12-12")).toBe("Sat, 12 Dec 2026")
  })

  it("writes the day a moment fell on, in the given time zone", () => {
    expect(formatInstantDate("2026-12-11T21:15:00+00:00", "UTC")).toBe(
      "11 Dec 2026"
    )
    expect(formatInstantDate("2026-12-11T21:15:00+00:00", "Asia/Baghdad")).toBe(
      "12 Dec 2026"
    )
  })

  it("uses the time zone the code runs in by default", () => {
    vi.stubEnv("TZ", "Asia/Baghdad")

    expect(formatInstantDate("2026-12-11T21:15:00+00:00")).toBe("12 Dec 2026")
  })

  it.each([
    ["2026-12-12", "2026-12-12", "12 Dec 2026"],
    ["2026-12-12", "2026-12-18", "12–18 Dec 2026"],
    ["2026-11-28", "2026-12-03", "28 Nov – 3 Dec 2026"],
    ["2026-12-28", "2027-01-03", "28 Dec 2026 – 3 Jan 2027"],
  ])("writes %s to %s as %j", (start, end, expected) => {
    expect(formatDateRange(start, end)).toBe(expected)
  })
})

describe("tripLengthInDays", () => {
  it("counts the first and the last day", () => {
    expect(tripLengthInDays("2026-12-12", "2026-12-12")).toBe(1)
    expect(tripLengthInDays("2026-12-28", "2027-01-03")).toBe(7)
  })

  it("is not thrown off by a daylight saving change", () => {
    expect(tripLengthInDays("2027-03-27", "2027-03-29")).toBe(3)
  })
})
