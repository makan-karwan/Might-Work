// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { searchCities, type City } from "@/lib/destinations"
import { success, type Result } from "@/lib/result"
import { CreateTripForm } from "./create-trip-form"

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }))
vi.mock("@/lib/destinations", () => ({ searchCities: vi.fn() }))
vi.mock("@/lib/trips", () => ({ createTrip: vi.fn() }))

const NO_MATCH = "No destination found for “Xyzzy”. Try another city."
const NOTHING_CHOSEN = "Choose a destination from the list."
// Longer than the pause in typing the search waits for.
const AFTER_TYPING_MS = 1000

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(async () => {
  // Also drops answers a failed test did not use, so they cannot reach the next test.
  vi.mocked(searchCities).mockReset()
  vi.useFakeTimers()
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(createElement(CreateTripForm, { initialDestination: null }))
  )
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// Opens or closes the city list. Closing it counts as having used the field, so its error shows.
async function toggleList() {
  await act(async () => document.getElementById("destination")!.click())
}

// Types over the text in the open city list.
async function type(text: string) {
  const input = document.querySelector<HTMLInputElement>("[cmdk-input]")!
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )!.set!
  await act(async () => {
    setValue.call(input, text)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

// Lets the search for the typed text start, and finish unless its answer is held back.
async function waitForSearch() {
  await act(async () => vi.advanceTimersByTimeAsync(AFTER_TYPING_MS))
}

// The error under the Destination field.
function destinationError() {
  return document.getElementById("destination-error")?.textContent
}

// Searches for "Xyzzy", which finds nothing, and leaves the list open.
async function searchWithoutMatch() {
  vi.mocked(searchCities).mockResolvedValueOnce(success([]))
  await toggleList()
  await type("Xyzzy")
  await waitForSearch()
}

describe("the destination error on Create a trip (issue #122)", () => {
  it("names the text that found no city", async () => {
    await searchWithoutMatch()
    await toggleList()

    expect(destinationError()).toBe(NO_MATCH)
  })

  it("forgets that text when a newer search fails", async () => {
    await searchWithoutMatch()
    vi.mocked(searchCities).mockRejectedValueOnce(new Error("offline"))
    await type("Xyzzyq")
    await waitForSearch()
    await toggleList()

    expect(searchCities).toHaveBeenLastCalledWith("Xyzzyq")
    expect(destinationError()).toBe(NOTHING_CHOSEN)
  })

  it("forgets that text while a newer search is waiting or running", async () => {
    let answer!: (result: Result<City[]>) => void
    await searchWithoutMatch()
    vi.mocked(searchCities).mockReturnValueOnce(
      new Promise((resolve) => (answer = resolve))
    )
    await type("Xyzzyq")
    await toggleList()
    expect(destinationError()).toBe(NOTHING_CHOSEN)

    await waitForSearch()
    expect(searchCities).toHaveBeenLastCalledWith("Xyzzyq")
    expect(destinationError()).toBe(NOTHING_CHOSEN)

    await act(async () => answer(success([])))
    expect(destinationError()).toBe(
      "No destination found for “Xyzzyq”. Try another city."
    )
  })

  it("forgets that text when the search is cleared", async () => {
    await searchWithoutMatch()
    await type("")
    await toggleList()

    expect(destinationError()).toBe(NOTHING_CHOSEN)
  })

  it("ignores an older search that finds nothing after a newer one started", async () => {
    let answerOlder!: (result: Result<City[]>) => void
    vi.mocked(searchCities)
      .mockReturnValueOnce(new Promise((resolve) => (answerOlder = resolve)))
      .mockRejectedValueOnce(new Error("offline"))
    await toggleList()
    await type("Xyzzy")
    await waitForSearch()
    await type("Xyzzyq")
    await act(async () => answerOlder(success([])))
    await waitForSearch()
    await toggleList()

    expect(destinationError()).toBe(NOTHING_CHOSEN)
  })
})
