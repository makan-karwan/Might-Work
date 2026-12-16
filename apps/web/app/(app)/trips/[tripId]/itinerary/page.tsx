import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"
import { CalendarDaysIcon, MapPinIcon, UsersIcon } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"

import { BackLink } from "@/components/back-link"
import { ItinerarySection } from "@/components/itinerary/itinerary-section"
import { InviteMembersDialog } from "@/components/trip/invite-members-dialog"
import { TripNav } from "@/components/trip/trip-nav"
import { loadItineraryPageData } from "@/lib/itinerary-page"
import { formatTripDateRange, listTripDates } from "@/lib/itinerary-view"
import { itineraryPath, MY_TRIPS_PATH } from "@/lib/paths"
import { requireUser } from "@/lib/session"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"
import type { TripStatus } from "@/lib/trips"

type Props = {
  params: Promise<{ tripId: string }>
}

const STATUS_LABELS: Record<TripStatus, string> = {
  draft: "Draft",
  inviting: "Inviting",
  planning: "Planning",
  ongoing: "Ongoing",
  completed: "Completed",
}

// Shares a single server load between generateMetadata and the page render.
const loadItinerary = cache(loadItineraryPageData)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tripId } = await params
  const result = await loadItinerary(tripId)
  if (!result.ok) return { title: "Itinerary" }

  const heading = result.data.trip.title || result.data.trip.city
  return { title: `${heading} – Itinerary` }
}

// Shared trip itinerary page (T4, issue #22: US-09, US-10, US-11, US-12, US-14). A visitor logs in
// first and then comes back here.
export default async function TripItineraryPage({ params }: Props) {
  const { tripId } = await params
  const user = await requireUser(itineraryPath(tripId))
  const result = await loadItinerary(tripId)

  if (!result.ok) {
    if (result.error === TRIP_NOT_FOUND) notFound()
    return <ItineraryLoadError message={result.error} />
  }

  const { trip, items } = result.data
  const dayCount = listTripDates(trip.startDate, trip.endDate).length
  const dayLabel = dayCount === 1 ? "1 day" : `${dayCount} days`
  const memberLabel =
    trip.memberCount === 1 ? "1 member" : `${trip.memberCount} members`

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <div className="space-y-6">
        {/* Trip summary banner above the shared itinerary. */}
        <header className="space-y-3 border border-border bg-card p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold tracking-widest text-primary uppercase">
              Shared Itinerary
            </p>
            <span className="border border-border bg-muted/50 px-2.5 py-0.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {STATUS_LABELS[trip.status]}
            </span>
          </div>

          <div className="space-y-1">
            {trip.title && (
              <p className="text-sm font-medium text-muted-foreground">
                {trip.title}
              </p>
            )}
            <h1 className="text-3xl font-semibold tracking-tight break-words text-foreground sm:text-4xl">
              {trip.city}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <MapPinIcon className="size-3.5" aria-hidden />
              {trip.country}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDaysIcon className="size-3.5" aria-hidden />
              {formatTripDateRange(trip.startDate, trip.endDate)} ({dayLabel})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <UsersIcon className="size-3.5" aria-hidden />
              {memberLabel}
            </span>
          </div>
        </header>

        <ItinerarySection
          trip={trip}
          initialItems={items}
          toolbarActions={<InviteMembersDialog trip={trip} currentUserId={user.id} />}
        />
      </div>
    </div>
  )
}

function ItineraryLoadError({ message }: { message: string }) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <Alert variant="destructive">
        <AlertTitle role="heading" aria-level={1}>
          Itinerary unavailable
        </AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    </div>
  )
}
