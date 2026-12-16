import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"

import { BackLink } from "@/components/back-link"
import { TripItineraryLive } from "@/components/itinerary/trip-itinerary-live"
import { TripNav } from "@/components/trip/trip-nav"
import { listTripInvitations } from "@/lib/invitations"
import { loadItineraryPageData } from "@/lib/itinerary-page"
import { itineraryPath, MY_TRIPS_PATH } from "@/lib/paths"
import { requireUser } from "@/lib/session"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"
import { getTripChanges } from "@/lib/trip-changes"

type Props = {
  params: Promise<{ tripId: string }>
}

// Read the cursor before the cached trip and items so a concurrent change is never skipped.
const loadCursor = cache(getTripChanges)
const loadItinerary = cache(loadItineraryPageData)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tripId } = await params
  await loadCursor(tripId)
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
  const changes = await loadCursor(tripId)
  const [result, invitations] = await Promise.all([
    loadItinerary(tripId),
    listTripInvitations(tripId),
  ])

  if (!result.ok) {
    if (result.error === TRIP_NOT_FOUND) notFound()
    return <ItineraryLoadError message={result.error} />
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <TripItineraryLive
        initialTrip={result.data.trip}
        initialItems={result.data.items}
        initialInvitations={invitations}
        currentUserId={user.id}
        initialCursor={changes.ok ? changes.data.cursor : undefined}
      />
    </div>
  )
}

// Renders the destructive alert state when the itinerary fails to load.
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
