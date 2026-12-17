import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"
import { CircleAlertIcon } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"

import { BackLink } from "@/components/back-link"
import { TripMembershipAction } from "@/components/trip/trip-membership-action"
import { TripNav } from "@/components/trip/trip-nav"
import { TripOverviewLive } from "@/components/trip/trip-overview-live"
import { listExpenses } from "@/lib/expenses"
import { listTripInvitations } from "@/lib/invitations"
import { listItems } from "@/lib/itinerary"
import { MY_TRIPS_PATH, tripPath } from "@/lib/paths"
import { requireUser } from "@/lib/session"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"
import { getTripChanges } from "@/lib/trip-changes"
import { getTrip } from "@/lib/trips"

type Props = { params: Promise<{ tripId: string }> }

// Read the cursor before the cached trip and lists so a concurrent change is never skipped.
const loadCursor = cache(getTripChanges)
const loadTrip = cache(getTrip)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tripId } = await params
  await loadCursor(tripId)
  const trip = await loadTrip(tripId)
  return { title: trip.ok ? `${trip.data.city} trip` : "Trip" }
}

// One trip (issue #20 + #22): where and when, its expenses at a glance and its shared itinerary.
// Opened after creating a trip (US-05), accepting an invitation (US-07) or from My trips (US-08).
// Someone who is not a member gets "Trip not found", the same as for a trip that does not exist.
export default async function TripPage({ params }: Props) {
  const { tripId } = await params
  const user = await requireUser(tripPath(tripId))
  const changes = await loadCursor(tripId)
  const [trip, invitations, items, expenses] = await Promise.all([
    loadTrip(tripId),
    listTripInvitations(tripId),
    listItems(tripId),
    listExpenses(tripId),
  ])

  if (!trip.ok && trip.error === TRIP_NOT_FOUND) notFound()

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
        {trip.ok && (
          <TripMembershipAction trip={trip.data} currentUserId={user.id} />
        )}
      </div>
      <TripNav />
      {trip.ok ? (
        <TripOverviewLive
          initialTrip={trip.data}
          initialInvitations={invitations}
          initialItemsResult={items}
          initialExpenses={expenses}
          currentUserId={user.id}
          initialCursor={changes.ok ? changes.data.cursor : undefined}
        />
      ) : (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle role="heading" aria-level={1}>
            This trip could not be loaded
          </AlertTitle>
          <AlertDescription>{trip.error}</AlertDescription>
        </Alert>
      )}
    </div>
  )
}
