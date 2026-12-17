// How trips and people look on the trip pages (issue #20): status names, colours and initials.

import type { City } from "@/lib/destinations"
import type { TripStatus } from "@/lib/trips"

// Show the region and country, omitting regions that repeat the city or country.
export function cityLocation(
  city: Pick<City, "region" | "country"> & { city?: string }
): string {
  const region = city.region?.trim()
  if (!region || region === city.city || region === city.country)
    return city.country

  return `${region}, ${city.country}`
}

// The trip states of the P4 state machine, as the trip pages name them.
export const TRIP_STATUS_LABELS: Record<TripStatus, string> = {
  draft: "Draft",
  inviting: "Inviting",
  planning: "Planning",
  ongoing: "Ongoing",
  completed: "Completed",
}

// Each member keeps the same avatar colour on every page.
const AVATAR_COLORS = [
  "bg-sky-700",
  "bg-emerald-700",
  "bg-amber-700",
  "bg-rose-700",
  "bg-violet-700",
  "bg-teal-700",
]

// Each destination gets its own colour, dark enough for white text (issue #56 keeps it as the
// fallback when a city has no photo).
const HUE_COUNT = 360
const COVER_LIGHTNESS = 0.42
const COVER_CHROMA = 0.1
const MAX_INITIALS = 2
const HASH_MULTIPLIER = 31

// A small, stable number for a piece of text, so the same name always gets the same colour.
function hash(text: string): number {
  let value = 0
  for (const char of text)
    value = (value * HASH_MULTIPLIER + char.charCodeAt(0)) >>> 0
  return value
}

// The background colour for a destination's cover, for example on the My trips cards.
export function destinationColor(city: string): string {
  return `oklch(${COVER_LIGHTNESS} ${COVER_CHROMA} ${hash(city) % HUE_COUNT})`
}

// The avatar colour (a Tailwind class) for a member.
export function avatarColor(userId: string): string {
  return AVATAR_COLORS[hash(userId) % AVATAR_COLORS.length]!
}

// Splits text into characters as people see them: an accented letter, a flag or a joined emoji is
// one character, even when it is stored as several. The locale is fixed so that the server and the
// browser always split the same way.
const CHARACTERS = new Intl.Segmenter("en", { granularity: "grapheme" })

// The first character of a word, or nothing when the word is empty.
function firstCharacter(word: string): string {
  const [first] = CHARACTERS.segment(word)
  return first?.segment ?? ""
}

// Up to two initials for an avatar: "Sara Ahmed" becomes "SA". "?" when there is no name.
export function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, MAX_INITIALS)
    .map(firstCharacter)
    .join("")
    .toUpperCase()
  return letters || "?"
}

// "1 member", "3 members", "0 items".
export function countLabel(
  count: number,
  singular: string,
  plural = `${singular}s`
): string {
  return `${count} ${count === 1 ? singular : plural}`
}
