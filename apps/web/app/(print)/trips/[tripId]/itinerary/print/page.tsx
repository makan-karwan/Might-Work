import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"

import { BackLink } from "@/components/back-link"
import { PrintToolbar } from "@/components/itinerary/print-toolbar"
import type { ItineraryItem } from "@/lib/itinerary"
import {
  exportDayTitle,
  exportedAtLabel,
  exportItemDetails,
  exportTitle,
} from "@/lib/itinerary-export"
import { loadItineraryPageData } from "@/lib/itinerary-page"
import {
  EMPTY_DAY_LABEL,
  formatTimeRange,
  formatTripDateRange,
  groupItemsByDay,
  ITEM_KIND_LABELS,
  type ItineraryDay,
} from "@/lib/itinerary-view"
import { itineraryExportPath, itineraryPath } from "@/lib/paths"
import { requireUser } from "@/lib/session"
import { countLabel } from "@/lib/trip-display"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"

type Props = {
  params: Promise<{ tripId: string }>
}

// A4 paper with even margins. The browser's own header and footer fit in the margin.
const PAGE_STYLE = "@page { size: A4; margin: 15mm; }"

const loadItinerary = cache(loadItineraryPageData)

// The title is also the name the browser suggests for the PDF file, so it leaves out the app name.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tripId } = await params
  const result = await loadItinerary(tripId)
  return {
    title: {
      absolute: result.ok ? exportTitle(result.data.trip) : "Itinerary",
    },
  }
}

// The whole itinerary on plain paper (US-19). It sits outside the app's frame, and the print dialog
// opens by itself so "Save as PDF" makes a file that opens without a network connection. A visitor
// logs in first and comes back here; someone who is not on the trip gets "Trip not found".
export default async function ItineraryExportPage({ params }: Props) {
  const { tripId } = await params
  await requireUser(itineraryExportPath(tripId))
  const result = await loadItinerary(tripId)
  if (!result.ok) {
    if (result.error === TRIP_NOT_FOUND) notFound()
    return (
      <ExportError message={result.error} backHref={itineraryPath(tripId)} />
    )
  }

  const { trip, items } = result.data
  const days = groupItemsByDay(trip.startDate, trip.endDate, items)
  const tripDayCount = days.filter((day) => day.dayNumber !== null).length
  const memberNames = trip.members.map((member) => member.name).join(", ")

  return (
    <div className="min-h-svh bg-white text-neutral-900 print:min-h-0">
      <style>{PAGE_STYLE}</style>
      <PrintToolbar backHref={itineraryPath(tripId)} />

      <main className="mx-auto max-w-3xl space-y-8 px-6 py-10 print:max-w-none print:p-0">
        <header className="space-y-2 border-b border-neutral-300 pb-6">
          <p className="text-xs font-semibold tracking-widest text-neutral-500 uppercase">
            Rebaz · Shared itinerary
          </p>
          <h1 className="text-3xl font-semibold tracking-tight break-words">
            {trip.title?.trim() || trip.city}
          </h1>
          <p className="text-sm text-neutral-700">
            {trip.city}, {trip.country} ·{" "}
            {formatTripDateRange(trip.startDate, trip.endDate)} (
            {countLabel(tripDayCount, "day")}) ·{" "}
            {countLabel(items.length, "item")}
          </p>
          {memberNames && (
            <p className="text-sm break-words text-neutral-700">
              Members: {memberNames}
            </p>
          )}
          <p className="text-xs text-neutral-500">
            {exportedAtLabel(new Date())}
          </p>
        </header>

        {days.map((day) => (
          <ExportDay key={day.date} day={day} />
        ))}
      </main>
    </div>
  )
}

// One day of the trip: its heading, then its items in time order, or a note that nothing is planned.
function ExportDay({ day }: { day: ItineraryDay }) {
  return (
    <section className="space-y-3">
      <h2 className="flex break-after-avoid flex-wrap items-baseline gap-x-3 border-b border-neutral-200 pb-1">
        <span className="text-lg font-semibold">{exportDayTitle(day)}</span>
        <span className="text-sm text-neutral-600">{day.label}</span>
      </h2>
      {day.items.length === 0 ? (
        <p className="text-sm text-neutral-500">{EMPTY_DAY_LABEL}</p>
      ) : (
        <ol className="space-y-3">
          {day.items.map((item) => (
            <ExportItem key={item.id} item={item} />
          ))}
        </ol>
      )}
    </section>
  )
}

// One item, kept whole on a single sheet: time and kind, the title, then its details.
function ExportItem({ item }: { item: ItineraryItem }) {
  return (
    <li className="grid break-inside-avoid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4">
      <div className="text-sm">
        <p className="font-medium tabular-nums">
          {formatTimeRange(item.startTime, item.endTime)}
        </p>
        <p className="text-xs tracking-wider text-neutral-500 uppercase">
          {ITEM_KIND_LABELS[item.kind]}
        </p>
      </div>
      <div className="min-w-0 space-y-1">
        <p className="font-semibold break-words">{item.title}</p>
        <dl className="space-y-0.5 text-sm text-neutral-700">
          {exportItemDetails(item).map(({ label, value }) => (
            <div key={label} className="flex gap-2">
              <dt className="shrink-0 text-neutral-500">{label}:</dt>
              <dd className="min-w-0 break-words whitespace-pre-line">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </li>
  )
}

// Shown when the itinerary could not be read, for example when the database cannot be reached.
// It has no print toolbar, so the print dialog does not open for an error.
function ExportError({
  message,
  backHref,
}: {
  message: string
  backHref: string
}) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-10">
      <BackLink href={backHref}>Back to itinerary</BackLink>
      <Alert variant="destructive">
        <AlertTitle role="heading" aria-level={1}>
          Itinerary unavailable
        </AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    </main>
  )
}
