import { describe, expect, it } from "vitest"

import {
  confirmEmailPath,
  expensesPath,
  invitationPath,
  invitationUrl,
  itineraryExportPath,
  itineraryPath,
  loginPath,
  MY_TRIPS_PATH,
  newTripPath,
  parseCityId,
  safeNextPath,
  tripIdFromPath,
  tripPath,
} from "./paths"

const ID = "10000000-0000-0000-0000-000000000001"

describe("page paths", () => {
  it("builds the trip and invitation pages", () => {
    expect(tripPath(ID)).toBe(`/trips/${ID}`)
    expect(invitationPath(ID)).toBe(`/invitations/${ID}`)
  })

  it("builds the other pages of a trip", () => {
    expect(itineraryPath(ID)).toBe(`/trips/${ID}/itinerary`)
    expect(itineraryExportPath(ID)).toBe(`/trips/${ID}/itinerary/print`)
    expect(expensesPath(ID)).toBe(`/trips/${ID}/expenses`)
  })

  it("encodes anything unusual in an id", () => {
    expect(tripPath("a/b")).toBe("/trips/a%2Fb")
    expect(expensesPath("a/b")).toBe("/trips/a%2Fb/expenses")
  })

  it("builds the full invitation link to send", () => {
    expect(invitationUrl("https://rebaz.test", ID)).toBe(
      `https://rebaz.test/invitations/${ID}`
    )
  })
})

describe("tripIdFromPath", () => {
  it.each([
    [`/trips/${ID}`, ID],
    [`/trips/${ID}/itinerary`, ID],
    ["/trips/nonsense", "nonsense"],
    ["/trips", null],
    ["/trips/new", null],
    ["/api/trips/1/changes", null],
    ["/", null],
  ])("reads %s", (pathname, expected) => {
    expect(tripIdFromPath(pathname)).toBe(expected)
  })
})

describe("newTripPath", () => {
  it("remembers the chosen city, also through the log-in page", () => {
    expect(newTripPath(5)).toBe("/trips/new?city=5")
    expect(loginPath(newTripPath(5))).toBe(
      "/accounts?next=%2Ftrips%2Fnew%3Fcity%3D5"
    )
  })

  it("works without a city", () => {
    expect(newTripPath(null)).toBe("/trips/new")
  })
})

describe("parseCityId", () => {
  it("reads the city id", () => {
    expect(parseCityId("5")).toBe(5)
  })

  it.each([
    undefined,
    "",
    "abc",
    "-1",
    "1.5",
    ["5", "6"],
    "99999999999999999999",
  ])("ignores %j", (value) => {
    expect(parseCityId(value)).toBeNull()
  })
})

describe("loginPath", () => {
  it("returns to the page the person was on", () => {
    expect(loginPath(`/invitations/${ID}`)).toBe(
      `/accounts?next=%2Finvitations%2F${ID}`
    )
  })

  it("never returns to another site", () => {
    expect(loginPath("https://evil.test")).toBe("/accounts?next=%2Ftrips")
  })
})

describe("confirmEmailPath", () => {
  it("goes on to the page the person was on", () => {
    expect(confirmEmailPath(`/invitations/${ID}`)).toBe(
      `/api/auth/confirm?next=%2Finvitations%2F${ID}`
    )
  })

  it.each([["https://evil.test"], [undefined]])(
    "goes to My trips for %s",
    (next) => {
      expect(confirmEmailPath(next)).toBe("/api/auth/confirm?next=%2Ftrips")
    }
  )
})

describe("safeNextPath", () => {
  it.each([
    ["/trips", "/trips"],
    ["/invitations/abc?x=1#top", "/invitations/abc?x=1#top"],
    ["/trips/../invitations", "/invitations"],
  ])("keeps the path %s on this site", (next, expected) => {
    expect(safeNextPath(next)).toBe(expected)
  })

  it.each([
    [null],
    [undefined],
    [42],
    [""],
    ["trips"],
    ["https://evil.test/trips"],
    ["//evil.test"],
    ["/\\evil.test"],
    ["//["],
    ["/.//evil.test"],
    ["/..//evil.test"],
    ["/%2e//evil.test"],
    ["/%2E%2E//evil.test"],
    ["/x/..//evil.test"],
    ["/.//evil.test/path?q=1"],
    ["/./\\evil.test"],
    ["/.///evil.test"],
    ["/.//["],
  ])("goes to My trips for %s", (next) => {
    expect(safeNextPath(next)).toBe(MY_TRIPS_PATH)
  })
})
