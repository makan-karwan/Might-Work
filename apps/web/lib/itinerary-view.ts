// Shared itinerary day grouping, date formatting and form validation helpers (T4, issue #22).

import type {
  ItemInput,
  ItemKind,
  ItineraryItem,
  TransportMode,
} from "@/lib/itinerary"
import { cleanText, failure, success, type Result } from "@/lib/result"
import { INVALID_LINK, isWebLink } from "@/lib/web-link"

export const ITEM_KINDS: readonly ItemKind[] = [
  "activity",
  "transport",
  "lodging",
]

export const ITEM_KIND_LABELS: Record<ItemKind, string> = {
  transport: "Transport",
  lodging: "Lodging",
  activity: "Activity",
}

export const TRANSPORT_MODES: readonly TransportMode[] = [
  "flight",
  "train",
  "bus",
  "car",
  "taxi",
  "ferry",
  "walk",
]

export const TRANSPORT_MODE_LABELS: Record<TransportMode, string> = {
  flight: "Flight",
  train: "Train",
  bus: "Bus",
  car: "Car",
  taxi: "Taxi",
  ferry: "Ferry",
  walk: "Walk",
}

export const EMPTY_DAY_LABEL = "Nothing planned"
export const MAX_TITLE_LENGTH = 200
export const MAX_TEXT_LENGTH = 200
// The same limits lib/itinerary.ts checks for the note and the web link (US-14).
export const MAX_NOTE_LENGTH = 2000
export const MAX_URL_LENGTH = 2048

const LOCALE = "en-GB"
const MS_PER_DAY = 86_400_000
const ISO_DATE_LENGTH = 10
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
const DEFAULT_START_TIME = "09:00"
const DEFAULT_END_TIME = "10:00"
const FIRST_DAY_NUMBER = 1
const HOURS_PER_DAY = 24
const MINUTES_PER_HOUR = 60
const TIME_DIGITS = 2
const TIME_PART_SEPARATOR = ":"
const FREEFORM_TIME_PATTERN = /^(\d{1,2}):([0-5]\d)(?:\s*(am|pm))?$/i
const MIN_12H_HOUR = 1
const NOON_HOUR = 12

export type ItineraryDay = {
  dayNumber: number | null
  date: string
  label: string
  items: ItineraryItem[]
}

export type ItemDraft = {
  kind: ItemKind
  title: string
  date: string
  startTime: string
  endTime: string
  location: string
  note: string
  url: string
  transportMode: TransportMode
  from: string
  to: string
  checkOutDate: string
}

export type TripDateBounds = {
  startDate: string
  endDate: string
}

export type TimeSlot = {
  date: string
  startTime: string
  endTime: string
}

// Reads "YYYY-MM-DD" as a UTC calendar date so formatting stays identical across time zones.
function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`)
}

// Formats a UTC date in British English without shifting across local time zones.
function formatUtc(date: Date, options: Intl.DateTimeFormatOptions): string {
  return date.toLocaleDateString(LOCALE, { timeZone: "UTC", ...options })
}

// Checks whether a string is a real "YYYY-MM-DD" calendar date (rejecting e.g. 2027-02-30).
export function isValidIsoDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false
  const date = toUtcDate(value)
  if (Number.isNaN(date.getTime())) return false
  return date.toISOString().slice(0, ISO_DATE_LENGTH) === value
}

// Lists every "YYYY-MM-DD" day from startDate through endDate inclusive.
export function listTripDates(startDate: string, endDate: string): string[] {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) return []
  if (endDate < startDate) return []

  const dates: string[] = []
  let currentMs = toUtcDate(startDate).getTime()
  const endMs = toUtcDate(endDate).getTime()

  while (currentMs <= endMs) {
    dates.push(new Date(currentMs).toISOString().slice(0, ISO_DATE_LENGTH))
    currentMs += MS_PER_DAY
  }
  return dates
}

// Formats a single day heading such as "Mon, 10 Jan 2027".
export function formatDayHeading(isoDate: string): string {
  return formatUtc(toUtcDate(isoDate), {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

// Formats a trip date span without repeating shared month or year values.
export function formatTripDateRange(
  startDate: string,
  endDate: string
): string {
  const start = toUtcDate(startDate)
  const end = toUtcDate(endDate)
  const endLabel = formatUtc(end, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })

  if (startDate === endDate) return endLabel
  if (start.getUTCFullYear() !== end.getUTCFullYear()) {
    const startLabel = formatUtc(start, {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    return `${startLabel} – ${endLabel}`
  }
  if (start.getUTCMonth() !== end.getUTCMonth()) {
    const startLabel = formatUtc(start, { day: "numeric", month: "short" })
    return `${startLabel} – ${endLabel}`
  }
  return `${start.getUTCDate()}–${endLabel}`
}

// Formats a time slot like "09:00 – 10:30".
export function formatTimeRange(startTime: string, endTime: string): string {
  return `${startTime} – ${endTime}`
}

// Parses a valid "HH:MM" time string into minutes since midnight.
function toMinutes(time: string): number | null {
  if (!TIME_PATTERN.test(time)) return null
  const [hours, minutes] = time.split(TIME_PART_SEPARATOR).map(Number)
  return hours! * MINUTES_PER_HOUR + minutes!
}

// Formats the duration between startTime and endTime, e.g. "2h 30m", "1h" or "45m".
export function formatDuration(startTime: string, endTime: string): string {
  const start = toMinutes(startTime)
  const end = toMinutes(endTime)
  if (start === null || end === null || end <= start) return ""

  const totalMinutes = end - start
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR)
  const minutes = totalMinutes % MINUTES_PER_HOUR

  if (hours === 0) return `${minutes}m`
  if (minutes === 0) return `${hours}h`
  return `${hours}h ${minutes}m`
}

// Formats a 1-based day index as a two-digit departures-board stamp ("01", "02", "12").
export function formatDayNumber(dayNumber: number): string {
  return String(dayNumber).padStart(TIME_DIGITS, "0")
}

// Parses freeform time input ("9:30", "14:45", "2:30 pm") into 24-hour "HH:MM", or null if invalid.
export function normalizeTimeInput(value: string): string | null {
  const match = FREEFORM_TIME_PATTERN.exec(value.trim())
  if (!match) return null

  let hours = Number(match[1])
  const minutes = match[2]!
  const meridiem = match[3]?.toLowerCase()

  if (meridiem) {
    if (hours < MIN_12H_HOUR || hours > NOON_HOUR) return null
    if (meridiem === "am" && hours === NOON_HOUR) hours = 0
    if (meridiem === "pm" && hours !== NOON_HOUR) hours += NOON_HOUR
  }

  if (hours >= HOURS_PER_DAY) return null
  return `${String(hours).padStart(TIME_DIGITS, "0")}:${minutes}`
}

// Compares two itinerary items chronologically by date, start time, end time and title.
export function compareItineraryItems(
  first: ItineraryItem,
  second: ItineraryItem
): number {
  return (
    first.date.localeCompare(second.date) ||
    first.startTime.localeCompare(second.startTime) ||
    first.endTime.localeCompare(second.endTime) ||
    first.title.localeCompare(second.title)
  )
}

// Groups itinerary items into chronological trip days (US-12), keeping empty days visible.
export function groupItemsByDay(
  startDate: string,
  endDate: string,
  items: readonly ItineraryItem[]
): ItineraryDay[] {
  const tripDates = listTripDates(startDate, endDate)
  const itemsByDate = new Map<string, ItineraryItem[]>()

  for (const item of [...items].sort(compareItineraryItems)) {
    const bucket = itemsByDate.get(item.date) ?? []
    bucket.push(item)
    itemsByDate.set(item.date, bucket)
  }

  const tripDateSet = new Set(tripDates)
  const extraDates = [...itemsByDate.keys()]
    .filter((date) => !tripDateSet.has(date))
    .sort()
  const allDates = [...tripDates, ...extraDates].sort()

  return allDates.map((date) => {
    const tripIndex = tripDates.indexOf(date)
    return {
      dayNumber: tripIndex >= 0 ? tripIndex + FIRST_DAY_NUMBER : null,
      date,
      label: formatDayHeading(date),
      items: itemsByDate.get(date) ?? [],
    }
  })
}

// Creates a blank form draft pre-filled with the selected trip date.
export function createEmptyDraft(defaultDate: string): ItemDraft {
  return {
    kind: "activity",
    title: "",
    date: defaultDate,
    startTime: DEFAULT_START_TIME,
    endTime: DEFAULT_END_TIME,
    location: "",
    note: "",
    url: "",
    transportMode: "flight",
    from: "",
    to: "",
    checkOutDate: "",
  }
}

// Turns an existing itinerary item into editable form state (US-10).
export function draftFromItem(item: ItineraryItem): ItemDraft {
  return {
    kind: item.kind,
    title: item.title,
    date: item.date,
    startTime: item.startTime,
    endTime: item.endTime,
    location: item.location ?? "",
    note: item.note ?? "",
    url: item.url ?? "",
    transportMode: item.transportMode ?? "flight",
    from: item.from ?? "",
    to: item.to ?? "",
    checkOutDate: item.checkOutDate ?? "",
  }
}

// Checks transport-only fields when the chosen item kind is "transport".
function validateTransportFields(
  draft: ItemDraft
): Result<Pick<ItemInput, "transportMode" | "from" | "to">> {
  if (!TRANSPORT_MODES.includes(draft.transportMode)) {
    return failure("Choose the form of transport.")
  }

  const from = cleanText(draft.from)
  const to = cleanText(draft.to)
  const missingRoute = !from || !to
  const routeTooLong =
    (from?.length ?? 0) > MAX_TEXT_LENGTH || (to?.length ?? 0) > MAX_TEXT_LENGTH

  if (missingRoute || routeTooLong) {
    return failure("Enter where you are leaving from and where you are going.")
  }

  return success({ transportMode: draft.transportMode, from, to })
}

// Checks the check-out date that a "lodging" item also needs (US-09).
function validateCheckOutDate(
  draft: ItemDraft,
  bounds: TripDateBounds
): Result<Pick<ItemInput, "checkOutDate">> {
  if (!isValidIsoDate(draft.checkOutDate)) {
    return failure("Choose a check-out date.")
  }
  if (draft.checkOutDate < draft.date) {
    return failure("The check-out date cannot be before the check-in date.")
  }
  if (draft.checkOutDate > bounds.endDate) {
    return failure(
      `The check-out date must be within the trip dates (${bounds.startDate} to ${bounds.endDate}).`
    )
  }

  return success({ checkOutDate: draft.checkOutDate })
}

// Validates a form draft against US-09, US-10 and US-14 rules before calling the server action.
export function validateItemDraft(
  draft: ItemDraft,
  bounds: TripDateBounds
): Result<ItemInput> {
  if (!ITEM_KINDS.includes(draft.kind)) {
    return failure("Choose transport, lodging or activity.")
  }

  const title = cleanText(draft.title)
  if (!title || title.length > MAX_TITLE_LENGTH) {
    return failure(`Enter a title (up to ${MAX_TITLE_LENGTH} characters).`)
  }

  if (!isValidIsoDate(draft.date)) {
    return failure("Choose a valid date.")
  }

  if (draft.date < bounds.startDate || draft.date > bounds.endDate) {
    return failure(
      `The date must be within the trip dates (${bounds.startDate} to ${bounds.endDate}).`
    )
  }

  const startTime = normalizeTimeInput(draft.startTime)
  const endTime = normalizeTimeInput(draft.endTime)
  if (!startTime || !endTime) {
    return failure(
      "Enter a valid start time and end time (e.g. 09:30 or 2:30 pm)."
    )
  }

  if (endTime <= startTime) {
    return failure("The end time must be after the start time.")
  }

  const location = cleanText(draft.location)
  if ((location?.length ?? 0) > MAX_TEXT_LENGTH) {
    return failure("The location is too long.")
  }

  // maxLength only limits what is typed or pasted, not a value merged in from another member's version.
  const note = cleanText(draft.note)
  if ((note?.length ?? 0) > MAX_NOTE_LENGTH) {
    return failure("The note is too long.")
  }

  const url = cleanText(draft.url)
  if (url && !isWebLink(url)) {
    return failure(INVALID_LINK)
  }
  if ((url?.length ?? 0) > MAX_URL_LENGTH) {
    return failure("The web link is too long.")
  }

  const baseInput: ItemInput = {
    kind: draft.kind,
    title,
    date: draft.date,
    startTime,
    endTime,
    location: location ?? undefined,
    note: note ?? undefined,
    url: url ?? undefined,
  }

  if (draft.kind === "activity") return success(baseInput)

  const details =
    draft.kind === "transport"
      ? validateTransportFields(draft)
      : validateCheckOutDate(draft, bounds)
  if (!details.ok) return details

  return success({ ...baseInput, ...details.data })
}

// Inserts or replaces a saved item in the list while preserving chronological order.
export function upsertItemInList(
  items: readonly ItineraryItem[],
  saved: ItineraryItem
): ItineraryItem[] {
  const remaining = items.filter((item) => item.id !== saved.id)
  return [...remaining, saved].sort(compareItineraryItems)
}

// Removes a deleted item from the local list.
export function removeItemFromList(
  items: readonly ItineraryItem[],
  itemId: string
): ItineraryItem[] {
  return items.filter((item) => item.id !== itemId)
}

// Returns true when two time slots fall on the same day and strictly overlap (touching is allowed).
export function slotsOverlap(first: TimeSlot, second: TimeSlot): boolean {
  if (first.date !== second.date) return false
  return first.startTime < second.endTime && second.startTime < first.endTime
}

// Finds every existing item on the same day that overlaps a candidate slot (US-13, O3).
export function findOverlappingItems(
  candidate: TimeSlot,
  existingItems: readonly ItineraryItem[],
  excludeItemId?: string
): ItineraryItem[] {
  if (!isValidIsoDate(candidate.date)) return []
  const startTime = normalizeTimeInput(candidate.startTime)
  const endTime = normalizeTimeInput(candidate.endTime)
  if (!startTime || !endTime || endTime <= startTime) return []

  const normalizedSlot = { date: candidate.date, startTime, endTime }
  return existingItems
    .filter(
      (item) => item.id !== excludeItemId && slotsOverlap(normalizedSlot, item)
    )
    .sort(compareItineraryItems)
}

// True when the member has been warned about every one of these overlaps, so the item can be saved. An
// overlap that turned up after the warning still needs its own warning (US-13).
export function areOverlapsConfirmed(
  overlaps: readonly ItineraryItem[],
  warnedItemIds: readonly string[]
): boolean {
  return overlaps.every((item) => warnedItemIds.includes(item.id))
}

// Maps each conflicting item id to the other items it overlaps on the same day.
export function findConflictingItemsMap(
  items: readonly ItineraryItem[]
): Map<string, ItineraryItem[]> {
  const conflicts = new Map<string, ItineraryItem[]>()

  for (const item of items) {
    const overlapping = findOverlappingItems(item, items, item.id)
    if (overlapping.length > 0) conflicts.set(item.id, overlapping)
  }

  return conflicts
}

// Summarizes clashing item names and time slots for warning banners (US-13).
export function formatOverlapSummary(items: readonly ItineraryItem[]): string {
  return items
    .map(
      (item) =>
        `"${item.title}" (${formatTimeRange(item.startTime, item.endTime)})`
    )
    .join(", ")
}
