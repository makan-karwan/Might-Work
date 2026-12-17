import { describe, expect, it } from "vitest"

import {
  avatarColor,
  cityLocation,
  countLabel,
  destinationColor,
  initials,
  TRIP_STATUS_LABELS,
} from "./trip-display"

describe("TRIP_STATUS_LABELS", () => {
  it("names every state of the trip", () => {
    expect(Object.values(TRIP_STATUS_LABELS)).toEqual([
      "Draft",
      "Inviting",
      "Planning",
      "Ongoing",
      "Completed",
    ])
  })
})

describe("cityLocation", () => {
  it("distinguishes same-named cities in the same country", () => {
    expect(cityLocation({ region: "Kiambu County", country: "Kenya" })).toBe(
      "Kiambu County, Kenya"
    )
    expect(cityLocation({ region: "Murang'a County", country: "Kenya" })).toBe(
      "Murang'a County, Kenya"
    )
  })

  it.each([null, "   ", " Istanbul ", "Türkiye"])(
    "shows only the country when the region is missing or redundant (%s)",
    (region) => {
      expect(
        cityLocation({ city: "Istanbul", region, country: "Türkiye" })
      ).toBe("Türkiye")
    }
  )

  it("trims a distinct region before displaying it", () => {
    expect(
      cityLocation({
        city: "Karuri",
        region: " Kiambu County ",
        country: "Kenya",
      })
    ).toBe("Kiambu County, Kenya")
  })
})

describe("destinationColor", () => {
  it("always gives a city the same colour", () => {
    expect(destinationColor("Istanbul")).toBe(destinationColor("Istanbul"))
    expect(destinationColor("Istanbul")).toMatch(
      /^oklch\(0\.42 0\.1 \d{1,3}\)$/
    )
  })

  it("gives different cities different colours", () => {
    expect(destinationColor("Istanbul")).not.toBe(destinationColor("Erbil"))
  })
})

describe("avatarColor", () => {
  it("always gives a member the same colour class", () => {
    const id = "10000000-0000-0000-0000-000000000001"

    expect(avatarColor(id)).toBe(avatarColor(id))
    expect(avatarColor(id)).toMatch(/^bg-[a-z]+-700$/)
  })
})

describe("initials", () => {
  it.each([
    ["Sara Ahmed", "SA"],
    ["  dara  ", "D"],
    ["Mohammed Wajdi Kareem", "MW"],
    ["", "?"],
    ["   ", "?"],
  ])("turns %j into %j", (name, expected) => {
    expect(initials(name)).toBe(expected)
  })

  // Issue #122. Each of these characters is stored as more than one UTF-16 unit.
  it.each([
    ["an emoji", "A 🙂", "A🙂"],
    ["a flag", "🇹🇷 Ahmed", "🇹🇷A"],
    ["a skin tone", "Sara 👍🏽", "S👍🏽"],
    ["a joined emoji", "👨‍👩‍👧 👩🏾‍🚀 Team", "👨‍👩‍👧👩🏾‍🚀"],
    ["a separate accent", "E\u0301va O\u0308zil", "E\u0301O\u0308"],
  ])("keeps %s whole", (_, name, expected) => {
    expect(initials(name)).toBe(expected)
  })
})

describe("countLabel", () => {
  it("uses the singular only for one", () => {
    expect(countLabel(1, "member")).toBe("1 member")
    expect(countLabel(3, "member")).toBe("3 members")
    expect(countLabel(0, "item")).toBe("0 items")
  })

  it("accepts an irregular plural", () => {
    expect(countLabel(2, "person", "people")).toBe("2 people")
  })
})
