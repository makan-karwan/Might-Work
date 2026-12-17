import { afterEach, describe, expect, it, vi } from "vitest"

import {
  avatarColor,
  cityLocation,
  countLabel,
  destinationColor,
  initials,
  TRIP_STATUS_LABELS,
} from "./trip-display"

afterEach(() => vi.unstubAllGlobals())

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
    ["\u200d\u200f \ufe0f", "?"], // Only invisible characters.
  ])("turns %j into %j", (name, expected) => {
    expect(initials(name)).toBe(expected)
  })

  // Issue #122. Each of these characters is stored as more than one UTF-16 unit.
  it.each([
    ["an emoji", "A 🙂", "A🙂"],
    ["a flag", "🇹🇷 Ahmed", "🇹🇷A"],
    ["a skin tone", "Sara 👍🏽", "S👍🏽"],
    ["a joined emoji", "👨‍👩‍👧 👩🏾‍🚀 Team", "👨‍👩‍👧👩🏾‍🚀"],
    ["a separate accent", "E\u0301va O\u0308zil", "ÉÖ"],
    ["a flag made of tags", "🏴󠁧󠁢󠁥󠁮󠁧󠁿 Harry", "🏴󠁧󠁢󠁥󠁮󠁧󠁿H"],
    ["a symbol shown as an emoji", "1️⃣ ❤️‍🔥", "1️⃣❤️‍🔥"],
    ["a Korean syllable", "\u1112\u1161\u11ab\u1100\u1173\u11af Kim", "한K"],
    ["an Arabic letter with vowel signs", "مُّحمد علي", "مُّع"],
    ["the Kurdish e typed as two characters", "ه\u200cژار ئارام", "ه\u200cئ"],
  ])("keeps %s whole", (_, name, expected) => {
    expect(initials(name)).toBe(expected)
  })

  // The server and the browser must agree, whichever Unicode version each of them has. "क्ष" is one
  // character only in newer versions, and "☇" counts as a pictograph only in older ones.
  it.each([
    ["क्षमा Rao", "क्R"],
    ["👩\u200d☇ Rao", "👩\u200d☇R"],
  ])("turns %j into %j for every Unicode version", (name, expected) => {
    expect(initials(name)).toBe(expected)
  })

  it.each([
    ["a joiner", "\u200dSara Ahmed", "SA"],
    ["a direction mark", "\u200fسارا \u200eAhmed", "سA"],
    ["an accent", "\u0301Sara Ahmed", "SA"],
    ["a joiner before an emoji", "\u200d👩🏾\u200d🚀", "👩🏾\u200d🚀"],
  ])("skips %s at the start", (_, name, expected) => {
    expect(initials(name)).toBe(expected)
  })

  // Right-to-left keyboards often insert a direction mark as a word of its own.
  it.each([
    ["between the words", "Sara \u200f Ahmed", "SA"],
    ["before the words", "\u200f Sara Ahmed", "SA"],
    ["as the only other word", "Sara \u200f", "S"],
    ["more than once", "\u200e \u200f Sara \u200e \u200f Ahmed Kareem", "SA"],
  ])("does not count a direction mark %s as a word", (_, name, expected) => {
    expect(initials(name)).toBe(expected)
  })

  it.each([
    ["an accent", "\u0301"],
    ["a control character", "\u0001"],
    ["a soft hyphen", "\u00ad"],
    ["a zero-width space", "\u200b"],
    ["a byte order mark", "\ufeff"],
    ["a Korean filler", "\u3164"],
    ["an empty Braille pattern", "\u2800"],
    ["the place of a missing object", "\ufffc"],
  ])("does not count %s on its own as a word", (_, word) => {
    expect(initials(`Sara ${word} Ahmed`)).toBe("SA")
    expect(initials(word)).toBe("?")
  })

  it.each([
    ["splits at a no-break space", "Sara\u00a0Ahmed", "SA"],
    ["splits at a next-line character", "Sara\u0085Ahmed", "SA"],
    ["does not split at a byte order mark", "Sa\ufeffra Ahmed", "SA"],
  ])("%s", (_, name, expected) => {
    expect(initials(name)).toBe(expected)
  })

  // In capitals, "ß" is "SS" and the single character "ﬁ" is "FI".
  it.each([
    ["ßara Ahmed", "SA"],
    ["ﬁona Kareem", "FK"],
    ["\u0345Sara Ahmed", "SA"], // A Greek accent that turns into a letter in capitals.
  ])("gives one capital for each word of %j", (name, expected) => {
    expect(initials(name)).toBe(expected)
  })

  // As in Firefox before version 125, where it is missing.
  it("works without Intl.Segmenter", async () => {
    vi.stubGlobal(
      "Intl",
      Object.create(Intl, { Segmenter: { value: undefined } })
    )
    vi.resetModules()
    const tripDisplay = await import("./trip-display")

    expect(tripDisplay.initials("A 🙂")).toBe("A🙂")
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
