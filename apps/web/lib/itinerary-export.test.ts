import { describe, expect, it, vi } from "vitest"

import type { ItineraryItem } from "@/lib/itinerary"

import {
  DELETED_USER_LABEL,
  exportDayTitle,
  exportedAtLabel,
  exportItemDetails,
  exportTitle,
  OUTSIDE_TRIP_LABEL,
  printWhenReady,
} from "./itinerary-export"

function makeItem(overrides: Partial<ItineraryItem> = {}): ItineraryItem {
  return {
    id: "30000000-0000-0000-0000-000000000001",
    tripId: "10000000-0000-0000-0000-000000000001",
    kind: "activity",
    title: "Old town walk",
    date: "2027-01-10",
    startTime: "09:00",
    endTime: "11:00",
    location: null,
    note: null,
    url: null,
    transportMode: null,
    from: null,
    to: null,
    checkOutDate: null,
    addedBy: { id: "20000000-0000-0000-0000-000000000001", name: "Sara" },
    createdAt: "2027-01-01T10:00:00Z",
    updatedAt: "2027-01-01T10:00:00Z",
    ...overrides,
  }
}

describe("exportTitle", () => {
  it("names the file after the trip title", () => {
    expect(exportTitle({ title: " Weekend away ", city: "Paris" })).toBe(
      "Weekend away itinerary"
    )
  })

  it("uses the city when the trip has no title", () => {
    expect(exportTitle({ title: null, city: "Paris" })).toBe("Paris itinerary")
    expect(exportTitle({ title: "  ", city: "Paris" })).toBe("Paris itinerary")
  })
})

describe("exportDayTitle", () => {
  it("numbers the days of the trip", () => {
    expect(exportDayTitle({ dayNumber: 3 })).toBe("Day 3")
  })

  it("labels a day outside the trip dates", () => {
    expect(exportDayTitle({ dayNumber: null })).toBe(OUTSIDE_TRIP_LABEL)
  })
})

describe("exportedAtLabel", () => {
  it("shows the export time in UTC", () => {
    expect(exportedAtLabel(new Date("2026-12-17T14:30:00Z"))).toBe(
      "Exported 17 Dec 2026, 14:30 UTC"
    )
  })
})

describe("exportItemDetails", () => {
  it("prints only who added a plain activity", () => {
    expect(exportItemDetails(makeItem())).toEqual([
      { label: "Added by", value: "Sara" },
    ])
  })

  it("prints every filled-in field in a fixed order", () => {
    const item = makeItem({
      location: "Main square",
      note: "Bring cash",
      url: "https://example.com/tour",
    })
    expect(exportItemDetails(item)).toEqual([
      { label: "Location", value: "Main square" },
      { label: "Note", value: "Bring cash" },
      { label: "Link", value: "https://example.com/tour" },
      { label: "Added by", value: "Sara" },
    ])
  })

  it("describes the journey of a transport item", () => {
    const item = makeItem({
      kind: "transport",
      transportMode: "flight",
      from: "Erbil",
      to: "Paris",
    })
    expect(exportItemDetails(item)[0]).toEqual({
      label: "Travel",
      value: "Flight from Erbil to Paris",
    })
  })

  it("uses whatever parts of an older transport item are present", () => {
    const modeOnly = makeItem({ kind: "transport", transportMode: "train" })
    const routeOnly = makeItem({
      kind: "transport",
      from: "Erbil",
      to: "Duhok",
    })
    expect(exportItemDetails(modeOnly)[0]).toEqual({
      label: "Travel",
      value: "Train",
    })
    expect(exportItemDetails(routeOnly)[0]).toEqual({
      label: "Travel",
      value: "from Erbil to Duhok",
    })
  })

  it("leaves out the journey when a transport item has none", () => {
    expect(exportItemDetails(makeItem({ kind: "transport" }))).toEqual([
      { label: "Added by", value: "Sara" },
    ])
  })

  it("ignores transport fields on other kinds of item", () => {
    const item = makeItem({
      kind: "activity",
      transportMode: "walk",
      from: "A",
      to: "B",
    })
    expect(exportItemDetails(item)).toEqual([
      { label: "Added by", value: "Sara" },
    ])
  })

  it("prints the check-out day of lodging", () => {
    const item = makeItem({ kind: "lodging", checkOutDate: "2027-01-12" })
    expect(exportItemDetails(item)[0]).toEqual({
      label: "Check-out",
      value: "Tue, 12 Jan 2027",
    })
  })

  it("leaves out check-out for lodging saved before check-out dates existed", () => {
    expect(exportItemDetails(makeItem({ kind: "lodging" }))).toEqual([
      { label: "Added by", value: "Sara" },
    ])
  })

  it("keeps the item when the person who added it deleted their account", () => {
    expect(exportItemDetails(makeItem({ addedBy: null }))).toEqual([
      { label: "Added by", value: DELETED_USER_LABEL },
    ])
  })
})

describe("printWhenReady", () => {
  it("waits for the web fonts before opening the print dialog", async () => {
    const order: string[] = []
    const ready = Promise.resolve().then(() => order.push("fonts"))
    const print = vi.fn(() => order.push("print"))

    await printWhenReady({ print, document: { fonts: { ready } } })

    expect(print).toHaveBeenCalledOnce()
    expect(order).toEqual(["fonts", "print"])
  })

  it("still opens the print dialog when a font fails to load", async () => {
    const print = vi.fn()
    const ready = Promise.reject(new Error("Font failed"))

    await expect(
      printWhenReady({ print, document: { fonts: { ready } } })
    ).resolves.toBeUndefined()
    expect(print).toHaveBeenCalledOnce()
  })

  it("prints straight away in a browser without the font loading API", async () => {
    const print = vi.fn()
    await printWhenReady({ print, document: {} })
    expect(print).toHaveBeenCalledOnce()
  })
})
