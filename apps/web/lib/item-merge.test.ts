import { describe, expect, it } from "vitest"

import { mergeDrafts } from "./item-merge"
import { createEmptyDraft, type ItemDraft } from "./itinerary-view"

const opened: ItemDraft = {
  ...createEmptyDraft("2027-01-10"),
  title: "Museum",
  note: "Buy tickets",
  url: "https://example.com/museum",
}

describe("mergeDrafts", () => {
  it("keeps another member's new note and link when I only changed the time", () => {
    const mine = { ...opened, startTime: "11:00", endTime: "12:00" }
    const theirs = {
      ...opened,
      note: "Tickets bought",
      url: "https://example.com/tickets",
    }

    expect(mergeDrafts(opened, mine, theirs)).toEqual({
      draft: { ...theirs, startTime: "11:00", endTime: "12:00" },
      clashes: [],
    })
  })

  it("keeps mine and shows theirs when we both changed the note", () => {
    const mine = { ...opened, note: "Meet at 10" }
    const theirs = { ...opened, note: "Tickets bought" }

    expect(mergeDrafts(opened, mine, theirs)).toEqual({
      draft: mine,
      clashes: [{ label: "Note", theirs: "Tickets bought" }],
    })
  })

  it("keeps a note I removed, and says when they removed the link I changed", () => {
    const mine = { ...opened, note: "", url: "https://example.com/new" }
    const theirs = { ...opened, url: "" }

    expect(mergeDrafts(opened, mine, theirs)).toEqual({
      draft: mine,
      clashes: [{ label: "Web link", theirs: "" }],
    })
  })

  it("has nothing to show when we made the same change", () => {
    const same = { ...opened, note: "Tickets bought" }

    expect(mergeDrafts(opened, same, same)).toEqual({
      draft: same,
      clashes: [],
    })
  })
})
