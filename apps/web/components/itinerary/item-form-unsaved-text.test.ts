// @vitest-environment happy-dom

// The itinerary page never loses what a member typed in the item form without telling them (#118).

import { act, createElement, type SetStateAction } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from "vitest"

import {
  addItem,
  deleteItem,
  listItems,
  updateItem,
  type ItineraryItem,
} from "@/lib/itinerary"
import { failure, success, type Result } from "@/lib/result"
import type { TripDetails } from "@/lib/trips"

import { ItinerarySection } from "./itinerary-section"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), info: vi.fn() } }))
vi.mock("@/lib/itinerary", () => ({
  addItem: vi.fn(),
  deleteItem: vi.fn(),
  listItems: vi.fn(),
  updateItem: vi.fn(),
}))

const TRIP = {
  id: "trip-1",
  startDate: "2027-01-10",
  endDate: "2027-01-12",
} as TripDetails

const MUSEUM: ItineraryItem = {
  id: "museum",
  tripId: TRIP.id,
  kind: "activity",
  title: "Museum",
  date: "2027-01-10",
  startTime: "11:00",
  endTime: "12:00",
  location: null,
  note: null,
  url: null,
  transportMode: null,
  from: null,
  to: null,
  checkOutDate: null,
  addedBy: null,
  createdAt: "2026-12-01T10:00:00Z",
  updatedAt: "2026-12-01T10:00:00Z",
}
const DINNER: ItineraryItem = {
  ...MUSEUM,
  id: "dinner",
  title: "Dinner",
  date: "2027-01-11",
  startTime: "19:00",
  endTime: "20:00",
}
const FLIGHT: ItineraryItem = {
  ...MUSEUM,
  id: "flight",
  kind: "transport",
  title: "Flight",
  transportMode: "flight",
  from: "Erbil",
  to: "Istanbul",
}
const HOTEL: ItineraryItem = {
  ...MUSEUM,
  id: "hotel",
  kind: "lodging",
  title: "Hotel",
  checkOutDate: "2027-01-12",
}

const CHANGED_AT = "2026-12-02T10:00:00Z"
const DISCARD_QUESTION = "Discard unsaved changes?"
const DELETED_NOTICE = "Another member has deleted this item"
const NOT_SAVED_ERROR = "Could not save the item. Please try again."
const SLOW_SAVE_NOTICE = "Saving is taking longer than usual"
const MAYBE_SAVED_WARNING = "may or may not be saved"
const SLOW_SAVE_MS = 10_000

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let pageItems: ItineraryItem[]

// Shows the trip's items. The page calls it to change them, and a test does what a live update would.
function showItems(next: SetStateAction<ItineraryItem[]>) {
  pageItems = typeof next === "function" ? next(pageItems) : next
  root.render(
    createElement(ItinerarySection, {
      trip: TRIP,
      initialItems: pageItems,
      items: pageItems,
      onItemsChange: showItems,
    })
  )
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.resetAllMocks()
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function renderPage(items: ItineraryItem[] = [MUSEUM, DINNER]) {
  act(() => showItems(items))
}

// A response that only arrives when the test says so.
function pendingRequest<T>() {
  let resolve!: (value: T | Promise<T>) => void
  const promise = new Promise<T>((accept) => {
    resolve = accept
  })
  return { promise, resolve }
}

// The buttons with this text or label. Dialogs are outside the page's own element.
function buttons(name: string, within: ParentNode = document) {
  return [...within.querySelectorAll("button")].filter(
    (button) =>
      button.textContent?.trim() === name ||
      button.getAttribute("aria-label") === name
  )
}

async function press(name: string, within?: ParentNode) {
  await act(async () => buttons(name, within)[0]!.click())
}

function card(title: string) {
  return [...container.querySelectorAll("article")].find((article) =>
    article.textContent?.includes(title)
  )!
}

function field(id: string) {
  return container.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    `#itinerary-${id}`
  )!
}

// Uses the native setter so React sees a change when the input event fires.
function type(id: string, value: string) {
  const input = field(id)
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(input),
    "value"
  )!.set!
  act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

// Presses Enter in a field, which submits the form and leaves the focus in the field.
async function pressEnterIn(id: string) {
  field(id).focus()
  await act(async () => container.querySelector("form")!.requestSubmit())
}

function formTitle() {
  return container.querySelector("form")
    ? container.querySelector("h2")!.textContent
    : null
}

function dialogText() {
  return document.querySelector('[role="alertdialog"]')?.textContent ?? ""
}

describe("while an item is being saved", () => {
  it.each([
    [MUSEUM, ["title", "start-time", "end-time", "location", "url", "note"]],
    [FLIGHT, ["from", "to"]],
    [HOTEL, ["title"]],
  ])("locks every field of $title", async (item, textFields) => {
    vi.mocked(listItems).mockReturnValueOnce(new Promise(() => {}))
    renderPage([item])
    await press("Edit")
    await pressEnterIn("title")

    for (const id of textFields) {
      expect([id, (field(id) as HTMLInputElement).readOnly]).toEqual([id, true])
    }
    const form = container.querySelector("form")!
    const enabled = [...form.querySelectorAll("button")].filter(
      (button) => !button.disabled
    )
    expect(enabled).toEqual([])
    type("title", "Typed while saving")
    expect(field("title").value).toBe(item.title)
    expect(buttons("Close form")[0]!.disabled).toBe(true)
    expect(document.activeElement).toBe(field("title"))
  })

  it("unlocks the fields and shows the error when the save fails", async () => {
    const save = pendingRequest<Result<ItineraryItem[]>>()
    vi.mocked(listItems).mockReturnValueOnce(save.promise)
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Bring student cards")
    await pressEnterIn("note")
    await press("Close form")
    await act(async () => save.resolve(failure("No connection")))

    expect(container.textContent).toContain("No connection")
    expect(field("note").value).toBe("Bring student cards")
    expect(field("note").readOnly).toBe(false)
    expect(buttons("Close form")[0]!.disabled).toBe(false)
  })

  it("adds another member's change to what is in the form at that moment", async () => {
    const load = pendingRequest<Result<ItineraryItem[]>>()
    vi.mocked(listItems).mockReturnValueOnce(load.promise)
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Bring student cards")
    type("end-time", "1:30 pm")
    await pressEnterIn("end-time")
    const changed = { ...MUSEUM, location: "Citadel", updatedAt: CHANGED_AT }
    await act(async () => load.resolve(success([changed, DINNER])))

    expect(container.textContent).toContain("Another member changed this item")
    expect(field("location").value).toBe("Citadel")
    expect(field("note").value).toBe("Bring student cards")
    // Saving wrote the time as 13:30. The merge does not bring back the older text.
    expect(field("end-time").value).toBe("13:30")
    expect(updateItem).not.toHaveBeenCalled()
  })

  it("does not open another form, so the result is always shown", async () => {
    const save = pendingRequest<Result<ItineraryItem>>()
    vi.mocked(listItems).mockResolvedValueOnce(success([MUSEUM, DINNER]))
    vi.mocked(updateItem).mockReturnValueOnce(save.promise)
    renderPage()
    await press("Edit", card("Museum"))
    type("title", "History museum")
    await pressEnterIn("title")
    await press("Edit", card("Dinner"))

    expect(toast.info).toHaveBeenCalledOnce()
    expect(field("title").value).toBe("History museum")
    expect(dialogText()).toBe("")

    const saved = { ...MUSEUM, title: "History museum", updatedAt: CHANGED_AT }
    await act(async () => save.resolve(success(saved)))
    expect(formTitle()).toBeNull()
    expect(container.textContent).toContain('Updated "History museum".')
  })

  it("does not close a form that was opened after the saved one", async () => {
    const save = pendingRequest<Result<ItineraryItem>>()
    vi.mocked(listItems).mockResolvedValueOnce(success([MUSEUM, DINNER]))
    vi.mocked(updateItem).mockReturnValueOnce(save.promise)
    vi.mocked(deleteItem).mockResolvedValueOnce(success(null))
    renderPage()
    await press("Edit", card("Museum"))
    type("title", "History museum")
    await pressEnterIn("title")
    // Deleting the item closes its form, although its save has not finished.
    await press("Delete", card("Museum"))
    await press("Delete item")
    expect(formTitle()).toBeNull()

    await press("Add item")
    type("title", "Lunch")
    await act(async () => save.resolve(success(MUSEUM)))
    expect(formTitle()).toBe("Add itinerary item")
    expect(field("title").value).toBe("Lunch")
  })
})

describe("opening another form", () => {
  // Every way to open a form, with the title of the form it opens.
  const WAYS_TO_OPEN: [string, () => Promise<void>, string][] = [
    ["Add item", () => press("Add item", container), "Add itinerary item"],
    ["Add to Day 2", () => press("Add to Day 2"), "Add itinerary item"],
    ["Plan Day 3", () => press("Plan Day 3"), "Add itinerary item"],
    [
      "Add on a compact day",
      async () => {
        if (buttons("Compact Day 3").length > 0) await press("Compact Day 3")
        await press("Add")
      },
      "Add itinerary item",
    ],
    [
      "Edit on another card",
      () => press("Edit", card("Dinner")),
      "Edit itinerary item",
    ],
  ]

  it.each(WAYS_TO_OPEN)(
    "with %s asks before discarding unsaved changes",
    async (_name, open, title) => {
      renderPage()
      await press("Edit", card("Museum"))
      type("note", "Half a note")
      await open()

      expect(dialogText()).toContain(DISCARD_QUESTION)
      await press("Keep editing")
      expect(dialogText()).toBe("")
      expect(field("title").value).toBe("Museum")
      expect(field("note").value).toBe("Half a note")

      await open()
      await press("Discard changes")
      expect(dialogText()).toBe("")
      expect(formTitle()).toBe(title)
      expect(field("title").value).not.toBe("Museum")
      expect(field("note").value).toBe("")
    }
  )

  it.each(WAYS_TO_OPEN)(
    "with %s does not ask when nothing was changed",
    async (_name, open, title) => {
      renderPage()
      await press("Edit", card("Museum"))
      type("note", "Half a note")
      type("note", "")
      await open()

      expect(dialogText()).toBe("")
      expect(formTitle()).toBe(title)
      expect(field("title").value).not.toBe("Museum")
    }
  )

  it("asks about an item that was not added yet", async () => {
    renderPage()
    await press("Add item")
    type("title", "Lunch")
    await press("Edit", card("Dinner"))

    expect(dialogText()).toContain(DISCARD_QUESTION)
    expect(addItem).not.toHaveBeenCalled()
  })

  it("does not count what another member changed as unsaved", async () => {
    const changed = { ...MUSEUM, note: "Closed", updatedAt: CHANGED_AT }
    vi.mocked(listItems).mockResolvedValueOnce(success([changed, DINNER]))
    renderPage()
    await press("Edit", card("Museum"))
    await pressEnterIn("title")
    expect(field("note").value).toBe("Closed")
    await press("Edit", card("Dinner"))

    expect(dialogText()).toBe("")
    expect(field("title").value).toBe("Dinner")
  })

  it("keeps the text when Edit is pressed again on the same card", async () => {
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Half a note")
    // The card has a newer version than the form, which the form adds when it is saved.
    act(() => showItems([{ ...MUSEUM, updatedAt: CHANGED_AT }, DINNER]))
    await press("Edit", card("Museum"))

    expect(dialogText()).toBe("")
    expect(field("note").value).toBe("Half a note")
  })

  it("keeps the open form when the other item was deleted during the question", async () => {
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Half a note")
    await press("Edit", card("Dinner"))
    act(() => showItems([MUSEUM]))
    await press("Discard changes")

    expect(dialogText()).toBe("")
    expect(formTitle()).toBe("Edit itinerary item")
    expect(field("title").value).toBe("Museum")
    expect(field("note").value).toBe("Half a note")
    expect(toast.info).toHaveBeenCalledExactlyOnceWith(
      "The item you wanted to edit has been deleted. Your unsaved changes are still here."
    )
  })

  it("opens the latest version of an item that was changed during the question", async () => {
    const changed = { ...DINNER, note: "Table for six", updatedAt: CHANGED_AT }
    vi.mocked(listItems).mockResolvedValueOnce(success([MUSEUM, changed]))
    vi.mocked(updateItem).mockResolvedValueOnce(success(changed))
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Half a note")
    await press("Edit", card("Dinner"))
    act(() => showItems([MUSEUM, changed]))
    await press("Discard changes")

    expect(field("title").value).toBe("Dinner")
    expect(field("note").value).toBe("Table for six")
    // So the first save is not held up by a change that was there before the form opened.
    await pressEnterIn("title")
    expect(updateItem).toHaveBeenCalledExactlyOnceWith(
      DINNER.id,
      expect.objectContaining({ note: "Table for six" }),
      CHANGED_AT
    )
    expect(toast.info).not.toHaveBeenCalled()
  })
})

describe("when the edited item is deleted", () => {
  it("by another member, says so at once and keeps the text to copy", async () => {
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Bring student cards")
    expect(container.textContent).not.toContain(DELETED_NOTICE)
    act(() => showItems([DINNER]))

    expect(formTitle()).toBe("Deleted itinerary item")
    expect(container.textContent).toContain(DELETED_NOTICE)
    expect(field("note").value).toBe("Bring student cards")
    expect(field("note").readOnly).toBe(true)
    expect(buttons("Save changes")[0]!.disabled).toBe(true)

    // The text only exists in this form, so it is not thrown away without asking either.
    await press("Edit", card("Dinner"))
    expect(dialogText()).toContain(DISCARD_QUESTION)
    await press("Keep editing")
    await press("Close form")
    expect(formTitle()).toBeNull()
  })

  it("by another member, says so once when saving finds out first", async () => {
    vi.mocked(listItems).mockResolvedValueOnce(success([DINNER]))
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Bring student cards")
    await pressEnterIn("note")

    expect(container.textContent!.split(DELETED_NOTICE)).toHaveLength(2)
    expect(field("note").value).toBe("Bring student cards")
    expect(updateItem).not.toHaveBeenCalled()
  })

  it("shows the item again when a later update still has it", async () => {
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Bring student cards")
    field("note").focus()
    act(() => showItems([DINNER]))
    expect(formTitle()).toBe("Deleted itinerary item")
    act(() => showItems([MUSEUM, DINNER]))

    expect(formTitle()).toBe("Edit itinerary item")
    expect(container.textContent).not.toContain(DELETED_NOTICE)
    expect(field("note").value).toBe("Bring student cards")
    expect(field("note").readOnly).toBe(false)
    expect(document.activeElement).toBe(field("note"))
    expect(buttons("Save changes")[0]!.disabled).toBe(false)
  })

  it("only says so while the item is gone, also when saving found out first", async () => {
    vi.mocked(listItems)
      .mockResolvedValueOnce(success([DINNER]))
      .mockResolvedValueOnce(success([MUSEUM, DINNER]))
    vi.mocked(updateItem).mockResolvedValueOnce(success(MUSEUM))
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Bring student cards")
    await pressEnterIn("note")

    // The item comes back with a live update, is gone in the next one, and comes back again.
    for (let update = 0; update < 2; update += 1) {
      act(() => showItems([DINNER]))
      expect(formTitle()).toBe("Deleted itinerary item")
      expect(container.textContent).toContain(DELETED_NOTICE)
      expect(container.textContent).not.toContain(NOT_SAVED_ERROR)

      act(() => showItems([MUSEUM, DINNER]))
      expect(formTitle()).toBe("Edit itinerary item")
      expect(container.textContent).not.toContain(DELETED_NOTICE)
      // What is still true: the save did not happen.
      expect(container.textContent).toContain(NOT_SAVED_ERROR)
    }

    await pressEnterIn("note")
    expect(updateItem).toHaveBeenCalledExactlyOnceWith(
      MUSEUM.id,
      expect.objectContaining({ note: "Bring student cards" }),
      MUSEUM.updatedAt
    )
    expect(formTitle()).toBeNull()
  })

  it("shows the error of an earlier save again when the item comes back", async () => {
    vi.mocked(listItems).mockResolvedValueOnce(failure("No connection"))
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Bring student cards")
    await pressEnterIn("note")
    act(() => showItems([DINNER]))
    expect(container.textContent).toContain(DELETED_NOTICE)
    expect(container.textContent).not.toContain("No connection")

    act(() => showItems([MUSEUM, DINNER]))
    expect(container.textContent).not.toContain(DELETED_NOTICE)
    expect(container.textContent).toContain("No connection")
    expect(field("note").value).toBe("Bring student cards")
  })

  it("by the member, closes the form", async () => {
    vi.mocked(deleteItem).mockResolvedValueOnce(success(null))
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Bring student cards")
    await press("Delete", card("Museum"))
    await press("Delete item")

    expect(formTitle()).toBeNull()
    expect(container.textContent).not.toContain(DELETED_NOTICE)
    expect(container.textContent).toContain('Deleted "Museum"')
  })

  it("by the member, does not close a form opened before the delete finished", async () => {
    const deletion = pendingRequest<Result<null>>()
    vi.mocked(deleteItem).mockReturnValueOnce(deletion.promise)
    renderPage()
    await press("Edit", card("Museum"))
    await press("Delete", card("Museum"))
    await press("Delete item")
    // A live update removes the card, and its dialog with it, before the delete answers.
    act(() => showItems([DINNER]))
    await press("Edit", card("Dinner"))
    type("note", "Table for six")
    await act(async () => deletion.resolve(success(null)))

    expect(field("title").value).toBe("Dinner")
    expect(field("note").value).toBe("Table for six")
  })
})

// Both ways to save an item, with the request that writes it and what the page says when it worked.
const WAYS_TO_SAVE = [
  {
    way: "adding",
    open: () => press("Add item", container),
    write: vi.mocked(addItem) as Mock<() => Promise<Result<ItineraryItem>>>,
    saved: { ...MUSEUM, id: "bazaar", title: "Bazaar" },
    status: 'Added "Bazaar" to the itinerary.',
  },
  {
    way: "editing",
    open: () => press("Edit", card("Museum")),
    write: vi.mocked(updateItem) as Mock<() => Promise<Result<ItineraryItem>>>,
    saved: { ...MUSEUM, title: "Bazaar", updatedAt: CHANGED_AT },
    status: 'Updated "Bazaar".',
  },
]

describe.each(WAYS_TO_SAVE)(
  "when $way an item takes too long",
  ({ open, write, saved, status }) => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    function pass(milliseconds: number) {
      act(() => vi.advanceTimersByTime(milliseconds))
    }

    // Saves an item while the reload before the save does not answer.
    async function saveWithPendingReload() {
      const reload = pendingRequest<Result<ItineraryItem[]>>()
      vi.mocked(listItems).mockReturnValueOnce(reload.promise)
      renderPage()
      await open()
      type("title", "Bazaar")
      await pressEnterIn("title")
      return reload
    }

    // Saves an item while the request that writes it does not answer.
    async function saveWithPendingWrite() {
      const request = pendingRequest<Result<ItineraryItem>>()
      vi.mocked(listItems).mockResolvedValueOnce(success([MUSEUM, DINNER]))
      write.mockReturnValueOnce(request.promise)
      renderPage()
      await open()
      type("title", "Bazaar")
      await pressEnterIn("title")
      expect(write).toHaveBeenCalledOnce()
      return request
    }

    function expectNotSavedMessage() {
      expect(toast.error).toHaveBeenCalledExactlyOnceWith(
        '"Bazaar" was not saved.',
        expect.anything()
      )
    }

    it("only says so after the limit, and then lets the member leave", async () => {
      await saveWithPendingWrite()
      pass(SLOW_SAVE_MS - 1)
      expect(container.textContent).not.toContain(SLOW_SAVE_NOTICE)
      expect(buttons("Close form")[0]!.disabled).toBe(true)
      expect(buttons("Cancel")[0]!.disabled).toBe(true)

      pass(1)
      const notice = container.querySelector('form [role="alert"]')!
      expect(notice.textContent).toContain(SLOW_SAVE_NOTICE)
      expect(document.activeElement).toBe(field("title"))
      // The text can be copied, but not changed or saved again: the save can still succeed.
      expect((field("title") as HTMLInputElement).readOnly).toBe(true)
      expect(buttons("Saving...")[0]!.disabled).toBe(true)
      expect(buttons("Close form")[0]!.disabled).toBe(false)
      expect(buttons("Cancel")[0]!.disabled).toBe(false)
    })

    it("says nothing when the save ends before the limit", async () => {
      const request = await saveWithPendingWrite()
      pass(SLOW_SAVE_MS - 1)
      await act(async () => request.resolve(failure("No connection")))
      expect(vi.getTimerCount()).toBe(0)

      // The next save has the whole limit again.
      vi.mocked(listItems).mockReturnValueOnce(new Promise(() => {}))
      await pressEnterIn("title")
      pass(SLOW_SAVE_MS - 1)
      expect(container.textContent).not.toContain(SLOW_SAVE_NOTICE)
      pass(1)
      expect(container.textContent).toContain(SLOW_SAVE_NOTICE)
    })

    it("ends like any other save when it succeeds after all", async () => {
      const request = await saveWithPendingWrite()
      pass(SLOW_SAVE_MS)
      await act(async () => request.resolve(success(saved)))

      expect(formTitle()).toBeNull()
      expect(container.textContent).toContain(status)
      expect(card("Bazaar")).toBeDefined()
      expect(toast.error).not.toHaveBeenCalled()
    })

    it("ends like any other save when it fails after all", async () => {
      const request = await saveWithPendingWrite()
      pass(SLOW_SAVE_MS)
      await act(async () => request.resolve(failure("No connection")))

      expect(container.textContent).not.toContain(SLOW_SAVE_NOTICE)
      expect(container.textContent).toContain("No connection")
      expect(field("title").value).toBe("Bazaar")
      expect((field("title") as HTMLInputElement).readOnly).toBe(false)
      expect(toast.error).not.toHaveBeenCalled()
    })

    it.each(["Close form", "Cancel"])(
      "sends nothing more after %s during the reload",
      async (button) => {
        const reload = await saveWithPendingReload()
        pass(SLOW_SAVE_MS)
        await press(button)
        expect(formTitle()).toBeNull()
        // At once, because the reload may never answer.
        expectNotSavedMessage()

        await act(async () => reload.resolve(success([MUSEUM, DINNER])))
        expect(write).not.toHaveBeenCalled()
        expectNotSavedMessage()
        expect(vi.getTimerCount()).toBe(0)
      }
    )

    it("shows the item when the write succeeds after the form was closed", async () => {
      const request = await saveWithPendingWrite()
      pass(SLOW_SAVE_MS)
      await press("Close form")
      expect(formTitle()).toBeNull()
      expect(card("Bazaar")).toBeUndefined()

      await act(async () => request.resolve(success(saved)))
      expect(card("Bazaar")).toBeDefined()
      expect(container.textContent).toContain(status)
      expect(toast.error).not.toHaveBeenCalled()
    })

    it.each([
      ["is refused", () => Promise.resolve(failure("Item not found"))],
      ["loses its connection", () => Promise.reject(new Error("offline"))],
    ])(
      "says so when the write %s after the form was closed",
      async (_name, answer) => {
        const request = await saveWithPendingWrite()
        pass(SLOW_SAVE_MS)
        await press("Close form")
        expect(toast.error).not.toHaveBeenCalled()

        await act(async () => request.resolve(answer()))
        expectNotSavedMessage()
      }
    )

    it("does not close the same form when it was opened again", async () => {
      const request = await saveWithPendingWrite()
      pass(SLOW_SAVE_MS)
      await press("Close form")
      await open()
      type("title", "Castle")
      await act(async () => request.resolve(success(saved)))

      expect(field("title").value).toBe("Castle")
      expect((field("title") as HTMLInputElement).readOnly).toBe(false)
      expect(container.textContent).toContain(status)
    })

    it("asks before another form replaces it, and can go on waiting", async () => {
      const request = await saveWithPendingWrite()
      pass(SLOW_SAVE_MS)
      await press("Edit", card("Dinner"))
      expect(dialogText()).toContain(DISCARD_QUESTION)
      // Not that the changes will be lost, because they can still be saved.
      expect(dialogText()).toContain(MAYBE_SAVED_WARNING)
      expect(toast.info).not.toHaveBeenCalled()

      await press("Keep editing")
      expect(container.textContent).toContain(SLOW_SAVE_NOTICE)
      expect(field("title").value).toBe("Bazaar")
      await act(async () => request.resolve(success(saved)))
      expect(formTitle()).toBeNull()
      expect(container.textContent).toContain(status)
    })

    it("sends nothing more when another form replaces it during the reload", async () => {
      const reload = await saveWithPendingReload()
      pass(SLOW_SAVE_MS)
      await press("Edit", card("Dinner"))
      await press("Discard changes")
      expect(field("title").value).toBe("Dinner")
      expectNotSavedMessage()

      await act(async () => reload.resolve(success([MUSEUM, DINNER])))
      expect(write).not.toHaveBeenCalled()
      expectNotSavedMessage()
    })

    it("leaves the form that replaced it alone when the write ends", async () => {
      const request = await saveWithPendingWrite()
      pass(SLOW_SAVE_MS)
      await press("Edit", card("Dinner"))
      await press("Discard changes")
      type("note", "Table for six")
      await act(async () => request.resolve(success(saved)))

      expect(field("title").value).toBe("Dinner")
      expect(field("note").value).toBe("Table for six")
      expect((field("note") as HTMLTextAreaElement).readOnly).toBe(false)
      expect(card("Bazaar")).toBeDefined()
      expect(container.textContent).toContain(status)
    })

    it("stops asking when the save succeeds during the question", async () => {
      const request = await saveWithPendingWrite()
      pass(SLOW_SAVE_MS)
      await press("Edit", card("Dinner"))
      await act(async () => request.resolve(success(saved)))

      expect(dialogText()).toBe("")
      expect(formTitle()).toBeNull()
      expect(container.textContent).toContain(status)
      // The question does not come back with the next form.
      await press("Edit", card("Dinner"))
      expect(dialogText()).toBe("")
      expect(field("title").value).toBe("Dinner")
    })

    it("goes on asking when the save fails during the question", async () => {
      const request = await saveWithPendingWrite()
      pass(SLOW_SAVE_MS)
      await press("Edit", card("Dinner"))
      await act(async () => request.resolve(failure("No connection")))

      expect(dialogText()).toContain(DISCARD_QUESTION)
      expect(dialogText()).toContain("They will be lost")
      expect(dialogText()).not.toContain(MAYBE_SAVED_WARNING)
      await press("Keep editing")
      expect(container.textContent).toContain("No connection")
      expect(field("title").value).toBe("Bazaar")
    })

    it("still saves the item when the member leaves the page", async () => {
      const reload = await saveWithPendingReload()
      const request = pendingRequest<Result<ItineraryItem>>()
      write.mockReturnValueOnce(request.promise)
      act(() => root.render(null))
      expect(vi.getTimerCount()).toBe(0)
      await act(async () => reload.resolve(success([MUSEUM, DINNER])))
      expect(write).toHaveBeenCalledOnce()
      expect(toast.error).not.toHaveBeenCalled()

      await act(async () => request.resolve(failure("No connection")))
      expectNotSavedMessage()
    })
  }
)

describe("when the edited item is deleted during its save", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("by another member, only says that, and lets the member leave after the limit", async () => {
    vi.mocked(listItems).mockReturnValueOnce(new Promise(() => {}))
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Bring student cards")
    await pressEnterIn("note")
    act(() => showItems([DINNER]))
    act(() => vi.advanceTimersByTime(SLOW_SAVE_MS))

    expect(container.textContent).toContain(DELETED_NOTICE)
    expect(container.textContent).not.toContain(SLOW_SAVE_NOTICE)
    await press("Close form")
    expect(formTitle()).toBeNull()
    expect(toast.error).toHaveBeenCalledOnce()
  })

  it.each(["reload", "write"])(
    "by the member, says nothing about the save when only the %s was running",
    async (running) => {
      const reload = pendingRequest<Result<ItineraryItem[]>>()
      const write = pendingRequest<Result<ItineraryItem>>()
      vi.mocked(listItems).mockReturnValueOnce(reload.promise)
      vi.mocked(updateItem).mockReturnValueOnce(write.promise)
      vi.mocked(deleteItem).mockResolvedValueOnce(success(null))
      renderPage()
      await press("Edit", card("Museum"))
      type("note", "Bring student cards")
      await pressEnterIn("note")
      if (running === "write") {
        await act(async () => reload.resolve(success([MUSEUM, DINNER])))
      }
      await press("Delete", card("Museum"))
      await press("Delete item")
      expect(formTitle()).toBeNull()

      await act(async () => {
        reload.resolve(success([MUSEUM, DINNER]))
        write.resolve(failure("Item not found"))
      })
      expect(updateItem).toHaveBeenCalledTimes(running === "write" ? 1 : 0)
      expect(toast.error).not.toHaveBeenCalled()
      expect(container.textContent).toContain('Deleted "Museum"')
    }
  )

  it("by the member, does not show the item again when the write succeeds after the delete", async () => {
    const write = pendingRequest<Result<ItineraryItem>>()
    vi.mocked(listItems).mockResolvedValueOnce(success([MUSEUM, DINNER]))
    vi.mocked(updateItem).mockReturnValueOnce(write.promise)
    vi.mocked(deleteItem).mockResolvedValueOnce(success(null))
    renderPage()
    await press("Edit", card("Museum"))
    type("note", "Bring student cards")
    await pressEnterIn("note")
    await press("Delete", card("Museum"))
    await press("Delete item")
    expect(card("Museum")).toBeUndefined()

    // The server saved the change before the delete, but its answer arrives last.
    await act(async () =>
      write.resolve(success({ ...MUSEUM, note: "Bring student cards" }))
    )
    expect(card("Museum")).toBeUndefined()
    expect(container.textContent).not.toContain('Updated "Museum"')
    expect(container.textContent).toContain('Deleted "Museum"')
    expect(toast.error).not.toHaveBeenCalled()
  })
})
