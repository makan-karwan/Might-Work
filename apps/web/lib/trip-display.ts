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

// The first character of a word as people see it, even when it is stored as several: a flag, or any
// other character with what belongs to it (accents, a skin tone, flag tags, joined emoji, and the
// non-joiner in older Kurdish spelling). Accents and invisible characters before it are skipped.
// Invisible are control and format characters, what Unicode says not to draw (such as the Korean
// fillers), the empty Braille pattern (\u2800) and the place of a missing object (\uFFFC).
//
// Intl.Segmenter does this too, but some browsers do not have it, and its answer depends on the
// Unicode version, so the server and the browser could show different initials. These classes give
// the same answer for every character both of them know. That takes \p{S} as well, because newer
// Unicode versions count fewer symbols as Extended_Pictographic.
//
// Not covered: letters that only some scripts draw as one. "क्षमा" gives "क्", not "क्ष", "น้ำ" gives
// "น้", and old Korean syllables without a character of their own give only their first letter.
const FIRST_CHARACTER =
  /(?:\p{Regional_Indicator}{2}|[^\p{M}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800\uFFFC])(?:[\p{M}\p{Emoji_Modifier}\u200C\u{E0020}-\u{E007F}]|\u200D[\p{S}\p{Extended_Pictographic}])*/u

// The first character of a word, or nothing when the word has none that can be seen.
function firstCharacter(word: string): string {
  return word.match(FIRST_CHARACTER)?.[0] ?? ""
}

// Up to two initials for an avatar: "Sara Ahmed" becomes "SA". "?" when there is no name.
export function initials(name: string): string {
  const letters = name
    .normalize("NFC") // Makes one character of a letter and its accent, or of a Korean syllable.
    .split(/\p{White_Space}+/u) // \s would also split at \uFEFF, which is invisible.
    .map(firstCharacter)
    .map((letter) => firstCharacter(letter.toUpperCase())) // In capitals, "ß" is "SS".
    .filter(Boolean) // Before the slice, so a word without a letter does not use up a place.
    .slice(0, MAX_INITIALS)
    .join("")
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
