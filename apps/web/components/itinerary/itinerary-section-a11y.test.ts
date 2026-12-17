// @vitest-environment happy-dom

import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ItineraryItem } from "@/lib/itinerary"
import type { TripDetails } from "@/lib/trips"

import { ItinerarySection } from "./itinerary-section"

vi.mock("@/lib/itinerary", () => ({
  addItem: vi.fn(),
  deleteItem: vi.fn(),
  listItems: vi.fn(),
  updateItem: vi.fn(),
}))

// Elements that are not allowed inside a button, which may only hold text-level content.
const NOT_ALLOWED_IN_BUTTON =
  "div, p, h1, h2, h3, h4, ul, ol, section, a, button"

const TRIP: TripDetails = {
  id: "trip",
  title: null,
  city: "Istanbul",
  country: "Turkey",
  imageUrl: null,
  imageCredit: null,
  imageSourceUrl: null,
  startDate: "2027-03-01",
  endDate: "2027-03-02",
  status: "planning",
  organizerId: null,
  memberCount: 1,
  itemCount: 3,
  members: [],
}

// Creates an item; the test only names what matters to it.
function createItem(changes: Partial<ItineraryItem>): ItineraryItem {
  return {
    id: "item",
    tripId: TRIP.id,
    kind: "activity",
    title: "Walk",
    date: TRIP.startDate,
    startTime: "09:00",
    endTime: "11:00",
    location: null,
    note: null,
    url: null,
    transportMode: null,
    from: null,
    to: null,
    checkOutDate: null,
    addedBy: null,
    createdAt: "",
    updatedAt: "",
    ...changes,
  }
}

// Two items that overlap on day 1, nothing on day 2, and one item on a day outside the trip.
const ITEMS = [
  createItem({ id: "walk" }),
  createItem({
    id: "flight",
    kind: "transport",
    startTime: "10:00",
    endTime: "12:00",
  }),
  createItem({ id: "late", date: "2027-03-09" }),
]

const DAY_NAMES = [
  "Day 1, Mon, 1 Mar 2027",
  "Day 2, Tue, 2 Mar 2027",
  "Other day, Tue, 9 Mar 2027",
]

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  container = document.body.appendChild(document.createElement("div"))
  root = createRoot(container)
  act(() =>
    root.render(
      createElement(ItinerarySection, { trip: TRIP, initialItems: ITEMS })
    )
  )
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

// The button of each day heading, in the order of the page.
function dayButtons(): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>("h2 > button")]
}

function names(buttons: HTMLButtonElement[]): (string | null)[] {
  return buttons.map((button) => button.getAttribute("aria-label"))
}

// The text a screen reader adds after the name of an element, which skips the hidden separator.
function descriptionOf(element: Element): string {
  const description = document.getElementById(
    element.getAttribute("aria-describedby")!
  )!
  const parts = [...description.children].map((part) => part.textContent)
  return parts.join(" ").replace("· ", "")
}

function findButton(text: string): HTMLButtonElement {
  return [...container.querySelectorAll("button")].find((button) =>
    button.textContent!.includes(text)
  )!
}

describe("day headings", () => {
  it("names every day's button after the day and date only", () => {
    expect(names(dayButtons())).toEqual(DAY_NAMES)
  })

  it("describes the button with the number of items and a conflict", () => {
    expect(dayButtons().map(descriptionOf)).toEqual([
      "2 items Conflict",
      "0 items",
      "1 item",
    ])
  })

  it("keeps the headings, with the same names, when the days are compacted", () => {
    act(() => findButton("Compact days").click())

    expect(names(dayButtons())).toEqual(DAY_NAMES)
    expect(dayButtons().map(descriptionOf)).toEqual([
      "2 items Conflict",
      "0 items",
      "1 item",
    ])
  })

  it("compacts and expands one day and says which state it is in", () => {
    const states = () =>
      dayButtons().map((button) => button.getAttribute("aria-expanded"))
    expect(states()).toEqual(["true", "true", "true"])

    act(() => dayButtons()[0]!.click())
    expect(states()).toEqual(["false", "true", "true"])

    act(() => dayButtons()[0]!.click())
    expect(states()).toEqual(["true", "true", "true"])
  })

  it("only has text-level content inside its buttons", () => {
    const invalid = () =>
      [...container.querySelectorAll("button")].flatMap((button) => [
        ...button.querySelectorAll(NOT_ALLOWED_IN_BUTTON),
      ])
    expect(invalid()).toEqual([])

    act(() => findButton("Compact days").click())
    expect(invalid()).toEqual([])
  })
})

describe("category filter", () => {
  // Which filter buttons are pressed in, read from the labelled group around them.
  function pressedFilters(): Record<string, string | null> {
    const group = container.querySelector(
      '[role="group"][aria-label="Filter items by category"]'
    )!
    return Object.fromEntries(
      [...group.querySelectorAll("button")].map((button) => [
        button.textContent,
        button.getAttribute("aria-pressed"),
      ])
    )
  }

  it("says which filter is on", () => {
    expect(pressedFilters()).toEqual({
      "All (3)": "true",
      "Activity (2)": "false",
      "Transport (1)": "false",
      "Lodging (0)": "false",
    })

    act(() => findButton("Transport (1)").click())
    expect(pressedFilters()).toEqual({
      "All (3)": "false",
      "Activity (2)": "false",
      "Transport (1)": "true",
      "Lodging (0)": "false",
    })
  })
})
