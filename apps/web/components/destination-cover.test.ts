// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { destinationColor } from "@/lib/trip-display"
import type { TripDetails } from "@/lib/trips"
import { InvitationCard } from "./invitations/invitation-card"
import { TripHeader } from "./trip/trip-header"
import { TripCard } from "./trips/trip-card"

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }))
vi.mock("@/lib/invitations", () => ({ acceptInvitation: vi.fn() }))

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
  vi.unstubAllGlobals()
  root.unmount()
  container.remove()
})

// Exercise Next Image's event handlers without making a network request.
async function finishPhoto(event: "load" | "error") {
  const image = container.querySelector("img")!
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
    await finishPhoto("load")
    expect(container.querySelectorAll("a")).toHaveLength(1)
    expect(container.querySelector("a")?.href).toContain(TRIP.id)
    expect(container.innerHTML).toContain("bg-black/65")
  })
})
