// @vitest-environment happy-dom

import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { City } from "@/lib/destinations"

import { CreateTripForm } from "./create-trip-form"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("@/lib/destinations", () => ({ searchCities: vi.fn() }))
vi.mock("@/lib/trips", () => ({ createTrip: vi.fn() }))

// A calendar cannot be used without a layout, so each date field is one button that picks `date`.
const picked = vi.hoisted(() => ({ date: "2999-06-01" }))
vi.mock("@/components/trips/date-picker", () => ({
  DatePicker: ({
    id,
    onChange,
  }: {
    id: string
    onChange: (date: string) => void
  }) =>
    createElement("button", {
      id,
      type: "button",
      onClick: () => onChange(picked.date),
    }),
}))

const ISTANBUL: City = {
  id: 1,
  city: "Istanbul",
  country: "Turkey",
  region: null,
  imageUrl: null,
  imageCredit: null,
  imageSourceUrl: null,
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  container = document.body.appendChild(document.createElement("div"))
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function renderForm(initialDestination: City | null) {
  act(() => root.render(createElement(CreateTripForm, { initialDestination })))
}

function pickDate(id: string) {
  act(() => container.querySelector<HTMLButtonElement>(`#${id}`)!.click())
}

function submitButton(): HTMLButtonElement {
  return container.querySelector<HTMLButtonElement>('button[type="submit"]')!
}

// The text a screen reader adds after "Create trip", or null without a description.
function description(): string | null {
  const id = submitButton().getAttribute("aria-describedby")
  return id && document.getElementById(id)!.textContent
}

describe("the Create trip button", () => {
  it("says what is still missing while it is disabled", () => {
    renderForm(null)

    expect(submitButton().disabled).toBe(true)
    expect(description()).toBe(
      "Choose a destination, a start date and an end date to create the trip."
    )
  })

  it("keeps the description up to date and drops it once the form is complete", () => {
    renderForm(ISTANBUL)
    expect(description()).toBe(
      "Choose a start date and an end date to create the trip."
    )

    pickDate("start-date")
    expect(description()).toBe("Choose an end date to create the trip.")

    pickDate("end-date")
    expect(submitButton().disabled).toBe(false)
    expect(submitButton().hasAttribute("aria-describedby")).toBe(false)
  })
})
