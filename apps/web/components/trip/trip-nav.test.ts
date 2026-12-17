import { useParams, usePathname } from "next/navigation"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { TripNav } from "./trip-nav"

vi.mock("next/navigation", () => ({ useParams: vi.fn(), usePathname: vi.fn() }))

const ID = "10000000-0000-0000-0000-000000000001"
const TRIP = `/trips/${ID}`

type Tab = { label: string; href: string; isCurrent: boolean }

// Renders the tabs as they are at an address, and reads back what a person gets to see.
function tabsAt(pathname: string): Tab[] {
  vi.mocked(useParams).mockReturnValue({ tripId: ID })
  vi.mocked(usePathname).mockReturnValue(pathname)
  const html = renderToStaticMarkup(createElement(TripNav))

  return [...html.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map(
    ([, attributes, label]) => ({
      label: label!,
      href: /href="([^"]*)"/.exec(attributes!)![1]!,
      isCurrent: attributes!.includes('aria-current="page"'),
    })
  )
}

// The names of the highlighted tabs at an address.
function highlightedAt(pathname: string): string[] {
  return tabsAt(pathname)
    .filter((tab) => tab.isCurrent)
    .map((tab) => tab.label)
}

describe("TripNav", () => {
  it("links to each page of the trip", () => {
    expect(tabsAt(TRIP).map(({ label, href }) => [label, href])).toEqual([
      ["Overview", TRIP],
      ["Itinerary", `${TRIP}/itinerary`],
      ["Expenses", `${TRIP}/expenses`],
      ["Activity", `${TRIP}/activity`],
    ])
  })

  it.each([
    [TRIP, "Overview"],
    [`${TRIP}/itinerary`, "Itinerary"],
    [`${TRIP}/expenses`, "Expenses"],
    [`${TRIP}/activity`, "Activity"],
  ])(
    "highlights only the open page when %s is opened directly",
    (pathname, label) => {
      expect(highlightedAt(pathname)).toEqual([label])
    }
  )

  it("follows the address with Back and Forward", () => {
    const visited = [TRIP, `${TRIP}/expenses`, TRIP, `${TRIP}/expenses`]

    expect(visited.map(highlightedAt)).toEqual([
      ["Overview"],
      ["Expenses"],
      ["Overview"],
      ["Expenses"],
    ])
  })

  it("highlights nothing on another page or another trip", () => {
    expect(highlightedAt(`${TRIP}/something-else`)).toEqual([])
    expect(
      highlightedAt("/trips/20000000-0000-0000-0000-000000000002")
    ).toEqual([])
  })
})
