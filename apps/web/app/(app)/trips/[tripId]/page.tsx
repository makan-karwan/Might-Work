import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"
import { CircleAlertIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert"

import { BackLink } from "@/components/back-link"
import { MembersSection } from "@/components/trip/members-section"
import { TripHeader } from "@/components/trip/trip-header"
import { listTripInvitations } from "@/lib/invitations"
import { MY_TRIPS_PATH, tripPath } from "@/lib/paths"
import { requireUser } from "@/lib/session"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"
import { getTrip } from "@/lib/trips"

type Props = { params: Promise<{ tripId: string }> }

// The page title and the page itself both need the trip; load it once per request.
const loadTrip = cache(getTrip)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const trip = await loadTrip((await params).tripId)
  return { title: trip.ok ? `${trip.data.city} trip` : "Trip" }
}

// One trip (issue #20): where and when, and its Members section with the Invite form (US-06).
// Opened after creating a trip (US-05), accepting an invitation (US-07) or from My trips (US-08).
// Someone who is not a member gets "Trip not found", the same as for a trip that does not exist.
export default async function TripPage({ params }: Props) {
  const { tripId } = await params
  const user = await requireUser(tripPath(tripId))
  const [trip, invitations] = await Promise.all([loadTrip(tripId), listTripInvitations(tripId)])

  if (!trip.ok && trip.error === TRIP_NOT_FOUND) notFound()

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      {trip.ok ? (
        <div className="flex flex-col gap-8">
          <TripHeader trip={trip.data} />
          <MembersSection trip={trip.data} invitations={invitations} currentUserId={user.id} />
        </div>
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
