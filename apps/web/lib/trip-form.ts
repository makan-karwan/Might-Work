// Checks for the Create a trip form (issue #20, US-04, US-05). They run as the person fills the
// form, so the Create trip button only becomes enabled once every required field is valid. The
// database checks the same rules again when the trip is saved.

import type { City } from "@/lib/destinations"

export const MAX_TITLE_LENGTH = 100

// Shown when the city search finds nothing (US-04, US-05).
export const NO_DESTINATION_FOUND = "No destination found"

export type NewTripForm = {
  destination: City | null
  startDate: string
  endDate: string
  title: string
}

export type NewTripErrors = Partial<Record<keyof NewTripForm, string>>

// What is missing or wrong in the form, by field. An empty object means it can be submitted.
export function validateNewTrip(
  form: NewTripForm,
  today: string
): NewTripErrors {
  const errors: NewTripErrors = {}

  if (!form.destination)
    errors.destination = "Choose a destination from the list."

  if (!form.startDate) errors.startDate = "Choose a start date."
  else if (form.startDate < today)
    errors.startDate = "The start date cannot be in the past."

  if (!form.endDate) errors.endDate = "Choose an end date."
  else if (form.startDate && form.endDate < form.startDate) {
    errors.endDate = "The end date cannot be before the start date."
  }

  if (form.title.trim().length > MAX_TITLE_LENGTH) {
    errors.title = `The title can be at most ${MAX_TITLE_LENGTH} characters.`
  }

  return errors
}

// Names of the required fields, as the hint under the form says them.
const REQUIRED_FIELD_NAMES = {
  destination: "a destination",
  startDate: "a start date",
  endDate: "an end date",
} as const

// The line under the form while the Create trip button is disabled: what is still missing, or a
// reminder to fix the problems shown above. Null once the form can be submitted.
export function submitHint(
  form: NewTripForm,
  errors: NewTripErrors
): string | null {
  const missing = (
    Object.keys(REQUIRED_FIELD_NAMES) as (keyof typeof REQUIRED_FIELD_NAMES)[]
  )
    .filter((field) => !form[field])
    .map((field) => REQUIRED_FIELD_NAMES[field])

  if (missing.length > 0) {
    return `Choose ${new Intl.ListFormat("en-GB", { type: "conjunction" }).format(missing)} to create the trip.`
  }
  return isValid(errors) ? null : "Fix the problems above to create the trip."
}

// True when the form has no problems left.
export function isValid(errors: NewTripErrors): boolean {
  return Object.keys(errors).length === 0
}
