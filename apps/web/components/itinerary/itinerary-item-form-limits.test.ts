// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { listItems, updateItem, type ItineraryItem } from "@/lib/itinerary"
import { draftFromItem } from "@/lib/itinerary-view"
import { success } from "@/lib/result"
import { ItineraryItemForm } from "./itinerary-item-form"

vi.mock("@/lib/itinerary", () => ({
  addItem: vi.fn(),
  listItems: vi.fn(),
  updateItem: vi.fn(),
}))

// The server's limits, written out so a change to only one side is noticed.
const NOTE_LIMIT = 2000
const URL_LIMIT = 2048

const ITEM: ItineraryItem = {
  id: "item-1",
  tripId: "trip-1",
  kind: "activity",
  title: "Old town walk",
  date: "2027-01-10",
  startTime: "10:00",
  endTime: "12:00",
  location: null,
  note: "Meet outside the station",
  url: "https://example.com/walk",
  transportMode: null,
  from: null,
  to: null,
  checkOutDate: null,
  addedBy: null,
  createdAt: "2026-12-11T10:00:00Z",
  updatedAt: "2026-12-11T10:00:00Z",
}

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.resetAllMocks()
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  act(() =>
    root.render(
      createElement(ItineraryItemForm, {
        tripId: ITEM.tripId,
        bounds: { startDate: "2027-01-10", endDate: "2027-01-12" },
        existingItems: [ITEM],
        mode: "edit",
        itemId: ITEM.id,
        itemVersion: ITEM.updatedAt,
        initialDraft: draftFromItem(ITEM),
        onSaved: vi.fn(),
        onItemsLoaded: vi.fn(),
        onCancel: vi.fn(),
      })
    )
  )
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function save() {
  await act(async () => {
    container.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
  })
}

describe("ItineraryItemForm text limits (US-14)", () => {
  it("limits the note and the web link to what the server accepts", () => {
    const note = container.querySelector<HTMLTextAreaElement>("#itinerary-note")
    const url = container.querySelector<HTMLInputElement>("#itinerary-url")
    expect(note?.maxLength).toBe(NOTE_LIMIT)
    expect(url?.maxLength).toBe(URL_LIMIT)
  })

  it.each([
    [{ note: "x".repeat(NOTE_LIMIT + 1) }, "The note is too long."],
    [
      { url: "https://example.com/".padEnd(URL_LIMIT + 1, "x") },
      "The web link is too long.",
    ],
  ])(
    "refuses text over the limit that came from another member, %#",
    async (changes, message) => {
      const updatedAt = "2026-12-12T10:00:00Z"
      vi.mocked(listItems).mockResolvedValue(
        success([{ ...ITEM, ...changes, updatedAt }])
      )

      // The first save adds the other member's text to the form, the second one checks it.
      await save()
      expect(container.textContent).toContain(
        "Another member changed this item"
      )
      await save()

      expect(container.textContent).toContain(message)
      expect(listItems).toHaveBeenCalledOnce()
      expect(updateItem).not.toHaveBeenCalled()
    }
  )
})
