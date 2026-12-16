import { notFound } from "next/navigation"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ItineraryItem } from "@/lib/itinerary"
import { loadItineraryPageData } from "@/lib/itinerary-page"
import { failure, success } from "@/lib/result"
import { requireUser } from "@/lib/session"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"
import type { TripDetails } from "@/lib/trips"

import ItineraryExportPage, { generateMetadata } from "./page"

// Keep the page independent of the browser, user session and database.
vi.mock("next/navigation", () => ({ notFound: vi.fn() }))
vi.mock("@/lib/session", () => ({ requireUser: vi.fn() }))
vi.mock("@/lib/itinerary-page", () => ({ loadItineraryPageData: vi.fn() }))
vi.mock("@/components/itinerary/print-toolbar", () => ({
  PrintToolbar: ({ backHref }: { backHref: string }) =>
    createElement("div", { "data-print-toolbar": backHref }),
}))

const TRIP_ID = "10000000-0000-0000-0000-000000000001"
const TRIP: TripDetails = {
  id: TRIP_ID,
  title: "Spring break",
  city: "Paris",
  country: "France",
  imageUrl: null,
  imageCredit: null,
  imageSourceUrl: null,
  startDate: "2027-01-10",
  endDate: "2027-01-11",
  status: "planning",
  organizerId: "20000000-0000-0000-0000-000000000001",
  memberCount: 2,
  itemCount: 2,
  members: [
    {
      id: "20000000-0000-0000-0000-000000000001",
      name: "Sara",
      email: "sara@example.com",
      role: "organizer",
      joinedAt: "2027-01-01T10:00:00Z",
    },
    {
      id: "20000000-0000-0000-0000-000000000002",
      name: "Ali",
      email: "ali@example.com",
      role: "member",
      joinedAt: "2027-01-02T10:00:00Z",
    },
  ],
}

function makeItem(overrides: Partial<ItineraryItem>): ItineraryItem {
  return {
    id: "30000000-0000-0000-0000-000000000001",
    tripId: TRIP_ID,
    kind: "activity",
    title: "Louvre",
    date: "2027-01-10",
    startTime: "10:00",
    endTime: "12:30",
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

const params = Promise.resolve({ tripId: TRIP_ID })

// Resolve the server page and keep only its visible text.
async function exportText() {
  const page = await ItineraryExportPage({ params })
  return renderToStaticMarkup(page)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
}

describe("Printable itinerary", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-12-17T14:30:00Z"))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("prints every item under its day, in time order, with its details", async () => {
    const flight = makeItem({
      id: "30000000-0000-0000-0000-000000000002",
      kind: "transport",
      title: "Flight home",
      date: "2027-01-11",
      startTime: "18:00",
      endTime: "21:00",
      transportMode: "flight",
      from: "Paris",
      to: "Erbil",
      addedBy: null,
    })
    const museum = makeItem({
      location: "Rue de Rivoli",
      note: "Tickets booked",
    })
    vi.mocked(loadItineraryPageData).mockResolvedValueOnce(
      success({ trip: TRIP, items: [flight, museum] })
    )

    const text = await exportText()

    expect(requireUser).toHaveBeenCalledWith(
      `/trips/${TRIP_ID}/itinerary/print`
    )
    expect(loadItineraryPageData).toHaveBeenCalledWith(TRIP_ID)
    expect(text).toContain("Spring break")
    expect(text).toContain("Paris, France · 10–11 Jan 2027 (2 days) · 2 items")
    expect(text).toContain("Members: Sara, Ali")
    expect(text).toContain("Exported 17 Dec 2026, 14:30 UTC")
    expect(text).toContain(
      "Day 1 Sun, 10 Jan 2027 10:00 – 12:30 Activity Louvre Location: Rue de Rivoli Note: Tickets booked Added by: Sara"
    )
    expect(text).toContain(
      "Day 2 Mon, 11 Jan 2027 18:00 – 21:00 Transport Flight home Travel: Flight from Paris to Erbil Added by: Deleted user"
    )
  })

  it("keeps empty days and leaves the toolbar pointing back to the itinerary", async () => {
    vi.mocked(loadItineraryPageData).mockResolvedValueOnce(
      success({ trip: { ...TRIP, title: null, members: [] }, items: [] })
    )

    const page = await ItineraryExportPage({ params })
    const html = renderToStaticMarkup(page)

    expect(html).toContain(`data-print-toolbar="/trips/${TRIP_ID}/itinerary"`)
    expect(html).toContain("@page { size: A4; margin: 15mm; }")
    expect(html).not.toContain("Members:")
    expect(html.match(/Nothing planned/g)).toHaveLength(2)
  })

  it("shows the load error without opening the print dialog", async () => {
    vi.mocked(loadItineraryPageData).mockResolvedValueOnce(
      failure("Please try again.")
    )

    const page = await ItineraryExportPage({ params })
    const html = renderToStaticMarkup(page)

    expect(html).toContain("Itinerary unavailable")
    expect(html).toContain("Please try again.")
    expect(html).not.toContain("data-print-toolbar")
  })

  it("returns a not-found response when trip access is denied", async () => {
    vi.mocked(loadItineraryPageData).mockResolvedValueOnce(
      failure(TRIP_NOT_FOUND)
    )
    const missing = new Error("Trip unavailable")
    vi.mocked(notFound).mockImplementationOnce(() => {
      throw missing
    })

    await expect(exportText()).rejects.toBe(missing)
    expect(notFound).toHaveBeenCalledOnce()
  })
})

describe("Printable itinerary title", () => {
  it("names the file after the trip, without the app name", async () => {
    vi.mocked(loadItineraryPageData).mockResolvedValueOnce(
      success({ trip: TRIP, items: [] })
    )
    expect(await generateMetadata({ params })).toEqual({
      title: { absolute: "Spring break itinerary" },
    })
  })

  it("falls back to a plain title when the trip cannot be read", async () => {
    vi.mocked(loadItineraryPageData).mockResolvedValueOnce(
      failure(TRIP_NOT_FOUND)
    )
    expect(await generateMetadata({ params })).toEqual({
      title: { absolute: "Itinerary" },
    })
  })
})
