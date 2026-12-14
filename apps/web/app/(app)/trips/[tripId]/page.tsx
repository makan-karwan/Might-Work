import Link from "next/link"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"
import { CircleAlertIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"

import { BackLink } from "@/components/back-link"
import { ItinerarySection } from "@/components/itinerary/itinerary-section"
import { InviteMembersDialog } from "@/components/trip/invite-members-dialog"
import { MembersSection } from "@/components/trip/members-section"
import { TripHeader } from "@/components/trip/trip-header"
import { TripMembershipAction } from "@/components/trip/trip-membership-action"
import { listTripInvitations } from "@/lib/invitations"
import { listItems } from "@/lib/itinerary"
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

// One trip (issue #20 + #22): where and when, its shared itinerary and its Members section.
// Opened after creating a trip (US-05), accepting an invitation (US-07) or from My trips (US-08).
// Someone who is not a member gets "Trip not found", the same as for a trip that does not exist.
export default async function TripPage({ params }: Props) {
  const { tripId } = await params
  const user = await requireUser(tripPath(tripId))
  const [trip, invitations, items] = await Promise.all([
    loadTrip(tripId),
    listTripInvitations(tripId),
    listItems(tripId),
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
      {trip.ok ? (
        <div className="flex flex-col gap-8">
          <TripHeader trip={trip.data} />
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-xl font-semibold tracking-wider uppercase">
                Itinerary
              </h2>
              <Button asChild size="xs" variant="outline">
                <Link href={`${tripPath(trip.data.id)}/itinerary`}>
                  Open full itinerary view
                </Link>
              </Button>
            </div>
            {items.ok ? (
              <ItinerarySection
                trip={trip.data}
                initialItems={items.data}
                toolbarActions={
                  <InviteMembersDialog
                    trip={trip.data}
                    currentUserId={user.id}
                  />
                }
              />
            ) : (
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertTitle>Itinerary could not be loaded</AlertTitle>
                <AlertDescription>{items.error}</AlertDescription>
              </Alert>
            )}
          </div>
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
