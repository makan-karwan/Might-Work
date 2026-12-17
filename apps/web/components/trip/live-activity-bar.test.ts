import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { ChangeLogEntry } from "@/lib/change-log"

import { LiveActivityBar } from "./live-activity-bar"

// Carol left the trip, so the other members can no longer read her profile.
const CAROL_LEFT: ChangeLogEntry = {
  id: 1,
  action: "member_left",
  summary: "left the trip",
  itemId: "carol",
  itemTitle: "Carol",
  userName: null,
  createdAt: "2026-12-18T09:00:00Z",
}

// What the bar shows about one change that has just come in.
function updateText(entry: ChangeLogEntry) {
  const bar = createElement(LiveActivityBar, {
    connectionState: { status: "live" },
    recentLog: [entry],
  })
  return renderToStaticMarkup(bar)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

describe("LiveActivityBar", () => {
  it("names a member who left", () => {
    expect(updateText(CAROL_LEFT)).toMatch(/1 new update Carol left the trip$/)
  })

  it("calls a member whose account was deleted a former member", () => {
    const erased = { ...CAROL_LEFT, itemId: null, itemTitle: "a former member" }
    expect(updateText(erased)).toMatch(
      /1 new update A former member left the trip$/
    )
  })

  it("names the organizer who withdrew an invitation or edited the trip", () => {
    expect(
      updateText({
        ...CAROL_LEFT,
        action: "invitation_withdrawn",
        summary: "withdrew an invitation",
        itemTitle: "an invitation",
        userName: "Alice",
      })
    ).toMatch(/1 new update Alice withdrew an invitation$/)
    expect(
      updateText({
        ...CAROL_LEFT,
        action: "trip_edited",
        summary: "changed the trip title, dates",
        itemTitle: "Weekend in Paris",
        userName: "Alice",
      })
    ).toMatch(/1 new update Alice changed the trip title, dates$/)
  })

  it("keeps Deleted user for every other change without a name", () => {
    expect(
      updateText({
        ...CAROL_LEFT,
        action: "item_added",
        summary: "added Museum",
        itemTitle: "Museum",
      })
    ).toMatch(/1 new update Deleted user added Museum$/)
  })
})
