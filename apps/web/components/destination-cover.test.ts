// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { searchCities, type City } from "@/lib/destinations"
import { destinationColor } from "@/lib/trip-display"
import type { TripDetails } from "@/lib/trips"
import { DestinationFinder } from "./home/destination-finder"
import { InvitationCard } from "./invitations/invitation-card"
import { TripHeader } from "./trip/trip-header"
import { CityPhoto } from "./trips/city-photo"
import { CreateTripForm } from "./trips/create-trip-form"
import { TripCard } from "./trips/trip-card"

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }))
vi.mock("@/lib/invitations", () => ({ acceptInvitation: vi.fn() }))
vi.mock("@/lib/destinations", () => ({ searchCities: vi.fn() }))
vi.mock("@/lib/trips", () => ({ createTrip: vi.fn() }))

// happy-dom drops OKLCH values when serializing inline styles.
vi.mock("@/lib/trip-display", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/trip-display")>()),
  destinationColor: (city: string) => (city === "Paris" ? "navy" : "olive"),
}))

const TRIP: TripDetails = {
  id: "trip-1",
  city: "Paris",
  country: "France",
  title: null,
  startDate: "2026-04-01",
  endDate: "2026-04-05",
  status: "planning",
  members: [],
  organizerId: null,
  memberCount: 0,
  itemCount: 0,
  imageUrl: "/paris.jpg",
  imageCredit: "Jane Doe, CC BY 2.0",
  imageSourceUrl: "https://commons.wikimedia.org/wiki/File:Paris.jpg",
}

const CITY: City = { ...TRIP, id: 42, region: null }
const CREDIT = `Photo: ${CITY.imageCredit}`

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  // Keep Next Image waiting for the explicit load or error event.
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(false)
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  vi.useRealTimers()
  vi.unstubAllGlobals()
  container.remove()
})

// Exercise Next Image's event handlers without making a network request.
async function finishPhoto(
  event: "load" | "error",
  parent: Element = container
) {
  const image = parent.querySelector("img")!
  if (event === "load") {
    // Supply the layout Next checks, since happy-dom does not run Tailwind or measure images.
    expect(image.parentElement?.classList.contains("relative")).toBe(true)
    image.parentElement!.style.position = "relative"
    image.width = 384
    image.height = 128
    Object.defineProperty(image, "decode", { value: () => Promise.resolve() })
  }
  await act(async () => {
    image.dispatchEvent(new Event(event))
  })
}

// Render the same header again when the trip photo changes.
function showHeader(overrides: Partial<TripDetails> = {}) {
  act(() =>
    root.render(createElement(TripHeader, { trip: { ...TRIP, ...overrides } }))
  )
}

describe("DestinationCover", () => {
  it("keeps the invitation colour and both invitation choices", () => {
    const invitation = {
      ...TRIP,
      tripId: TRIP.id,
      invitedByName: "Alex",
      sentAt: "2026-03-01",
    }
    act(() => root.render(createElement(InvitationCard, { invitation })))
    expect(container.querySelector("img")).toBeNull()
    expect(container.innerHTML).toContain(destinationColor(TRIP.city))
    expect(container.querySelector("button")?.textContent).toMatch(/accept/i)
    expect(container.querySelector("a")?.textContent).toBe("Not now")
  })

  it("fills the cover with a decorative, cropped city photo", () => {
    showHeader()
    const image = container.querySelector("img")!
    expect(image.src).toContain("paris.jpg")
    expect(image.alt).toBe("")
    expect(image.dataset.nimg).toBe("fill")
    expect(image.classList.contains("object-cover")).toBe(true)
  })

  it.each([null, ""])(
    "keeps the city colour without a photo (%s)",
    (imageUrl) => {
      showHeader({ imageUrl })
      expect(container.innerHTML).toContain(destinationColor(TRIP.city))
      expect(container.querySelector("img, a")).toBeNull()
      expect(container.innerHTML).not.toContain("bg-black/65")
    }
  )

  it("drops a broken photo and retries a new URL", async () => {
    showHeader()
    await finishPhoto("error")
    expect(container.querySelector("img, a")).toBeNull()
    expect(container.innerHTML).toContain(destinationColor(TRIP.city))
    expect(container.innerHTML).not.toContain("bg-black/65")
    showHeader({ imageUrl: "/replacement.jpg" })
    expect(container.querySelector("img")?.src).toContain("replacement.jpg")
  })

  it.each([null, TRIP.imageUrl])(
    "mutes completed trips with photo %s",
    (imageUrl) => {
      showHeader({ imageUrl, status: "completed" })
      expect(
        container.firstElementChild?.classList.contains("saturate-[.35]")
      ).toBe(true)
    }
  )

  it("shows the overlay and linked credit only after loading", async () => {
    showHeader()
    expect(container.querySelector("a")).toBeNull()
    await finishPhoto("load")
    expect(container.innerHTML).toContain("bg-black/65")
    const link = container.querySelector("a")
    expect(link?.href).toBe(TRIP.imageSourceUrl)
    expect(link?.textContent).toBe(`Photo: ${TRIP.imageCredit}`)
  })

  it("keeps a single trip link on a card with a loaded photo", async () => {
    act(() => root.render(createElement(TripCard, { trip: TRIP })))
    expect(container.textContent).not.toContain(CREDIT)
    await finishPhoto("load")
    expect(container.textContent).toContain(CREDIT)
    expect(container.querySelectorAll("a")).toHaveLength(1)
    expect(container.querySelector("a")?.href).toContain(TRIP.id)
    expect(container.innerHTML).toContain("bg-black/65")
  })

  it.each([null, "", "   ", "Jane Doe", "Jane Doe, ", ", CC BY 2.0"])(
    "requires a credit (%s) on every cover",
    (imageCredit) => {
      const trip = { ...TRIP, imageCredit }
      showHeader({ imageCredit })
      expect(container.querySelector("img")).toBeNull()
      act(() => root.render(createElement(TripCard, { trip })))
      expect(container.querySelector("img")).toBeNull()
      expect(container.innerHTML).toContain(destinationColor(trip.city))
      act(() =>
        root.render(
          createElement(CityPhoto, { city: { ...CITY, imageCredit } })
        )
      )
      expect(container.querySelector("img")).toBeNull()
      expect(container.innerHTML).toContain(destinationColor(trip.city))
    }
  )

  it("keeps the header colour if its required Commons link is missing", () => {
    showHeader({ imageSourceUrl: null })
    expect(container.querySelector("img, a")).toBeNull()
  })

  it("removes a completed card's old credit while replacing a photo that fails", async () => {
    const trip = { ...TRIP, status: "completed" as const }
    act(() => root.render(createElement(TripCard, { trip })))
    await finishPhoto("load")
    expect(container.textContent).toContain(CREDIT)
    expect(container.innerHTML).toContain("saturate-[.35]")
    const replacement = {
      ...trip,
      imageUrl: "/other.jpg",
      imageCredit: "Sam, CC0",
    }
    act(() => root.render(createElement(TripCard, { trip: replacement })))
    expect(container.textContent).not.toContain("Photo:")
    await finishPhoto("error")
    expect(container.querySelector("img")).toBeNull()
    expect(container.textContent).not.toContain("Photo:")
    expect(container.innerHTML).toContain(destinationColor(trip.city))
  })
})

// Exercise the actual search popover and its debounced, mocked server call.
async function searchForCity(city: City) {
  vi.mocked(searchCities).mockResolvedValueOnce({ ok: true, data: [city] })
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('button[role="combobox"]')!
      .click()
  )
  const input = document.querySelector<HTMLInputElement>("[cmdk-input]")!
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )!.set!
    setter.call(input, city.city)
    input.dispatchEvent(new Event("input", { bubbles: true }))
    await vi.runOnlyPendingTimersAsync()
  })
  vi.useRealTimers()
  return document.querySelector<HTMLElement>('[role="option"]')!
}

describe("City photos in search and on the homepage", () => {
  it("keeps a city without credit selectable by keyboard without showing its photo", async () => {
    act(() => root.render(createElement(DestinationFinder)))
    const option = await searchForCity({ ...CITY, imageCredit: null })
    expect(option.querySelector("img")).toBeNull()
    expect(option.innerHTML).toContain(destinationColor(CITY.city))
    const input = document.querySelector<HTMLInputElement>("[cmdk-input]")!
    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
      )
    })
    expect(container.querySelector("h2")?.textContent).toBe(CITY.city)
    expect(container.querySelector("img")).toBeNull()
    expect(container.textContent).not.toContain("Photo:")
  })

  it.each(["home", "create trip"])(
    "credits the thumbnail without a link and selects it on %s",
    async (page) => {
      act(() =>
        root.render(
          page === "home"
            ? createElement(DestinationFinder)
            : createElement(CreateTripForm, { initialDestination: null })
        )
      )
      const option = await searchForCity(CITY)
      expect(option.textContent).not.toContain(CREDIT)
      await finishPhoto("load", option)
      expect(option.textContent).toContain(CREDIT)
      expect(
        option.querySelector('[aria-hidden="true"]')?.textContent
      ).not.toContain(CREDIT)
      expect(option.querySelector("a, button")).toBeNull()
      await act(async () => option.click())
      expect(
        container.querySelector('[role="combobox"]')?.textContent
      ).toContain(CITY.city)
      if (page === "home") {
        expect(container.textContent).not.toContain(CREDIT)
        await finishPhoto("load")
        const link = container.querySelector('a[href*="commons.wikimedia.org"]')
        expect(link?.textContent).toBe(CREDIT)
        expect(link?.getAttribute("href")).toBe(CITY.imageSourceUrl)
        expect(
          container.querySelector('a[href="/trips/new?city=42"]')
        ).not.toBeNull()
      }
    }
  )

  it("lets users select a failed thumbnail and keeps a failed homepage photo uncredited", async () => {
    act(() => root.render(createElement(DestinationFinder)))
    const option = await searchForCity(CITY)
    await finishPhoto("error", option)
    expect(option.querySelector("img")).toBeNull()
    expect(option.textContent).not.toContain(CREDIT)
    await act(async () => option.click())
    await finishPhoto("error")
    expect(container.querySelector("img")).toBeNull()
    expect(container.textContent).not.toContain(CREDIT)
    expect(container.innerHTML).toContain(destinationColor(CITY.city))
  })

  it("wraps a long plain credit without a source and resets it on replacement", async () => {
    const imageCredit = "LongName".repeat(20) + ", CC BY 4.0"
    const city = { ...CITY, imageSourceUrl: null, imageCredit }
    act(() => root.render(createElement(CityPhoto, { city })))
    await finishPhoto("load")
    expect(container.querySelector("a")).toBeNull()
    expect(container.querySelector(".wrap-anywhere")?.textContent).toContain(
      imageCredit
    )
    const replacement = { ...CITY, imageUrl: "/replacement.jpg" }
    act(() => root.render(createElement(CityPhoto, { city: replacement })))
    expect(container.textContent).not.toContain("Photo:")
    await finishPhoto("load")
    expect(container.textContent).toBe(CREDIT)
  })
})
