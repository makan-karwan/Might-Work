// How the printable itinerary reads (US-19): the file's title, the day headings and the lines
// printed under each item, so a saved PDF holds everything the itinerary page shows.

import type { ItineraryItem } from "@/lib/itinerary"
import {
  formatDayHeading,
  TRANSPORT_MODE_LABELS,
  type ItineraryDay,
} from "@/lib/itinerary-view"
import type { TripDetails } from "@/lib/trips"

export type ExportDetail = {
  label: string
  value: string
}

// Show the same labelled time zone to everyone, like the Activity page.
const EXPORTED_AT_FORMAT = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
})

export const DELETED_USER_LABEL = "Deleted user"
export const OUTSIDE_TRIP_LABEL = "Outside the trip dates"

// The document title, which browsers also offer as the PDF file name: "Weekend in Paris itinerary".
export function exportTitle(trip: Pick<TripDetails, "title" | "city">): string {
  return `${trip.title?.trim() || trip.city} itinerary`
}

// "Day 1" for a day of the trip. An item dated outside the trip still gets printed, under its own label.
export function exportDayTitle(day: Pick<ItineraryDay, "dayNumber">): string {
  return day.dayNumber === null ? OUTSIDE_TRIP_LABEL : `Day ${day.dayNumber}`
}

// When the file was made, so a printed copy shows how up to date it is.
export function exportedAtLabel(now: Date): string {
  return `Exported ${EXPORTED_AT_FORMAT.format(now)} UTC`
}

// "Flight from Erbil to Paris". Older items may lack a part, so only the parts present are used.
function travelSummary(item: ItineraryItem): string {
  const mode = item.transportMode
    ? TRANSPORT_MODE_LABELS[item.transportMode]
    : null
  const from = item.from ? `from ${item.from}` : null
  const to = item.to ? `to ${item.to}` : null
  return [mode, from, to].filter(Boolean).join(" ")
}

// The lines printed under an item's title, leaving out the fields that are empty.
export function exportItemDetails(item: ItineraryItem): ExportDetail[] {
  const details: ExportDetail[] = []
  const travel = item.kind === "transport" ? travelSummary(item) : ""

  if (travel) details.push({ label: "Travel", value: travel })
  if (item.kind === "lodging" && item.checkOutDate) {
    details.push({
      label: "Check-out",
      value: formatDayHeading(item.checkOutDate),
    })
  }
  if (item.location) details.push({ label: "Location", value: item.location })
  if (item.note) details.push({ label: "Note", value: item.note })
  if (item.url) details.push({ label: "Link", value: item.url })
  details.push({
    label: "Added by",
    value: item.addedBy?.name ?? DELETED_USER_LABEL,
  })

  return details
}

type PrintTarget = {
  print: () => void
  document: { fonts?: { ready: Promise<unknown> } }
}

// Opens the browser's print dialog, where "Save as PDF" makes the file. It waits for the web fonts
// first, so the file does not fall back to a different font, but opens the dialog even if a font
// fails to load: a file in a fallback font is better than no file.
export async function printWhenReady(target: PrintTarget): Promise<void> {
  try {
    await target.document.fonts?.ready
  } catch {
    // Print with whatever fonts did load.
  } finally {
    target.print()
  }
}
