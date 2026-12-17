// The app's page addresses in one place (issue #20), so links and redirects always agree.

export const HOME_PATH = "/"
export const LOGIN_PATH = "/accounts"
export const CONFIRM_EMAIL_PATH = "/api/auth/confirm"
export const MY_TRIPS_PATH = "/trips"
export const NEW_TRIP_PATH = "/trips/new"
export const INVITATIONS_PATH = "/invitations"
export const NO_ACCESS_PATH = "/no-access"

// The query parameter of NEW_TRIP_PATH that says which city was already chosen.
const CITY_PARAM = "city"

// Any address works as the base: it is only used to read a relative path, never to visit it.
const PARSE_BASE = "https://rebaz.invalid"

// Create a trip, with the destination already filled in when a city was chosen (US-04, US-05).
export function newTripPath(cityId: number | null): string {
  return cityId === null
    ? NEW_TRIP_PATH
    : `${NEW_TRIP_PATH}?${CITY_PARAM}=${cityId}`
}

// The city id in NEW_TRIP_PATH's ?city=, or null when it is missing or not a number.
export function parseCityId(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

// The page for one trip.
export function tripPath(tripId: string): string {
  return `${MY_TRIPS_PATH}/${encodeURIComponent(tripId)}`
}

// A trip's full itinerary (US-12).
export function itineraryPath(tripId: string): string {
  return `${tripPath(tripId)}/itinerary`
}

// A trip's itinerary laid out for printing or saving as a PDF file (US-19).
export function itineraryExportPath(tripId: string): string {
  return `${itineraryPath(tripId)}/print`
}

// A trip's shared expenses, and who owes whom (US-17, US-18).
export function expensesPath(tripId: string): string {
  return `${tripPath(tripId)}/expenses`
}

// A trip's change history (US-16).
export function activityPath(tripId: string): string {
  return `${tripPath(tripId)}/activity`
}

// The trip id in the address of a trip page, such as /trips/<id>/itinerary, or null on other pages.
export function tripIdFromPath(pathname: string): string | null {
  if (pathname === NEW_TRIP_PATH) return null
  return /^\/trips\/([^/]+)/.exec(pathname)?.[1] ?? null
}

// The page for one invitation. This is the link people are sent (US-06, US-07).
export function invitationPath(invitationId: string): string {
  return `${INVITATIONS_PATH}/${encodeURIComponent(invitationId)}`
}

// The full invitation link to copy and send by hand, for example from the Members section.
export function invitationUrl(origin: string, invitationId: string): string {
  return new URL(invitationPath(invitationId), origin).toString()
}

// The log-in page, which sends the person back to `next` once they have logged in or registered
// (US-07: "asked to register first and then returned to the invitation").
export function loginPath(next: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(safeNextPath(next))}`
}

// Where the link in the confirmation email leads: it logs the person in, then sends them on to
// `next`, so someone who has to confirm their email still gets back to the invitation (US-07).
export function confirmEmailPath(next: unknown): string {
  return `${CONFIRM_EMAIL_PATH}?next=${encodeURIComponent(safeNextPath(next))}`
}

// Where to go after logging in, from an untrusted ?next= value. Only paths on this site are
// allowed, so a link cannot send people to another site; anything else goes to My trips.
// Browsers read "//evil.test" and "/\evil.test" as other sites, so compare after parsing. The
// path is checked again after parsing too, because removing "." and ".." segments can turn
// "/.//evil.test" into "//evil.test".
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/")) return MY_TRIPS_PATH

  try {
    const url = new URL(next, PARSE_BASE)
    const path = `${url.pathname}${url.search}${url.hash}`
    const staysOnSite =
      url.origin === PARSE_BASE &&
      new URL(path, PARSE_BASE).origin === PARSE_BASE
    return staysOnSite ? path : MY_TRIPS_PATH
  } catch {
    return MY_TRIPS_PATH
  }
}
