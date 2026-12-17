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

// Pastes like a browser, which silently drops what does not fit in a field's maxLength.
function paste(id: string, text: string) {
  const field = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    `#itinerary-${id}`
  )!
  const pasted = field.maxLength < 0 ? text : text.slice(0, field.maxLength)
  // Use the native setter so React sees a change when the input event fires.
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(field),
    "value"
  )!.set!
  act(() => {
    setter.call(field, pasted)
    field.dispatchEvent(new Event("input", { bubbles: true }))
  })
  return field
}

async function save() {
  await act(async () => {
    container.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
  })
}

describe("ItineraryItemForm text limits (US-14)", () => {
  it.each([
    ["note", "x".repeat(2500), NOTE_LIMIT, "The note is too long."],
    [
      "url",
      "https://example.com/".padEnd(2300, "x"),
      URL_LIMIT,
      "The web link is too long.",
    ],
  ])(
    "keeps a pasted %s that is too long and refuses it until it is shorter",
    async (id, text, limit, message) => {
      const field = paste(id, text)
      await save()

      expect(container.textContent).toContain(message)
      expect(field.value).toBe(text)
      expect(listItems).not.toHaveBeenCalled()
      expect(updateItem).not.toHaveBeenCalled()

      const shorter = text.slice(0, limit)
      paste(id, shorter)
      expect(container.textContent).not.toContain(message)

      vi.mocked(listItems).mockResolvedValue(success([ITEM]))
      vi.mocked(updateItem).mockResolvedValue(success(ITEM))
      await save()
      expect(updateItem).toHaveBeenCalledExactlyOnceWith(
        ITEM.id,
        expect.objectContaining({ [id]: shorter }),
        ITEM.updatedAt
      )
    }
  )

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
