// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ChangeLogEntry } from "@/lib/change-log"
import { LIVE_REFRESH_INTERVAL_MS } from "@/lib/live-updates"

import { ActivityLive } from "./activity-live"

// Bob left the trip before the page was opened, so the other members can no longer read his profile.
const BOB_LEFT: ChangeLogEntry = {
  id: 1,
  action: "member_left",
  summary: "left the trip",
  itemId: "bob",
  itemTitle: "Bob",
  userName: null,
  createdAt: "2026-12-18T09:00:00Z",
}

const fetchChanges = vi.fn<typeof fetch>()
let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal("fetch", fetchChanges)
  vi.useFakeTimers()
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function renderActivity(initialEntries: ChangeLogEntry[]) {
  act(() =>
    root.render(createElement(ActivityLive, { tripId: "t1", initialEntries }))
  )
}

// Answer the page's next 5-second check with new entries, newest first.
async function receive(log: ChangeLogEntry[]) {
  fetchChanges.mockResolvedValueOnce(Response.json({ cursor: log[0]!.id, log }))
  await act(() => vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS))
}

// Who did what, one line per entry from newest to oldest, without the times.
function activityLines() {
  return [...container.querySelectorAll("li p")].map((line) => line.textContent)
}

describe("ActivityLive", () => {
  it("names a member who left before the page was opened", () => {
    renderActivity([BOB_LEFT])
    expect(activityLines()).toEqual(["Bob left the trip"])
  })

  it("names who left, withdrew an invitation or edited the trip while the page is open", async () => {
    renderActivity([BOB_LEFT])

    await receive([
      {
        ...BOB_LEFT,
        id: 5,
        itemId: null,
        itemTitle: "a former member",
      },
      {
        ...BOB_LEFT,
        id: 4,
        action: "trip_edited",
        summary: "changed the trip title, dates",
        itemTitle: "Weekend in Paris",
        userName: "Alice",
      },
      {
        ...BOB_LEFT,
        id: 3,
        action: "invitation_withdrawn",
        summary: "withdrew an invitation",
        itemTitle: "an invitation",
        userName: "Alice",
      },
      { ...BOB_LEFT, id: 2, itemId: "carol", itemTitle: "Carol" },
    ])

    expect(activityLines()).toEqual([
      "A former member left the trip",
      "Alice changed the trip title, dates",
      "Alice withdrew an invitation",
      "Carol left the trip",
      "Bob left the trip",
    ])
  })
})
