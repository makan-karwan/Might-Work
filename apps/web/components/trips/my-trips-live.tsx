"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { CircleAlertIcon, LuggageIcon, PlusIcon } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"

import { PageHeader } from "@/components/page-header"
import { LiveActivityBar } from "@/components/trip/live-activity-bar"
import { InvitationList } from "@/components/trips/invitation-list"
import { TripCard } from "@/components/trips/trip-card"
import { useMyTripsLive } from "@/hooks/use-my-trips-live"
import type { MyInvitation } from "@/lib/invitations"
import { NEW_TRIP_PATH } from "@/lib/paths"
import type { Result } from "@/lib/result"
import { countLabel } from "@/lib/trip-display"
import type { TripSummary } from "@/lib/trips"

type MyTripsLiveProps = {
  initialTrips: Result<TripSummary[]>
  initialInvitations: Result<MyInvitation[]>
}

// Live-updating My trips view with 5-second background polling for trips and invitations (T7, US-07, US-08).
export function MyTripsLive({
  initialTrips,
  initialInvitations,
}: MyTripsLiveProps) {
  const [trips, setTrips] = useState(initialTrips)
  const [invitations, setInvitations] = useState(initialInvitations)
  const { connectionState } = useMyTripsLive((snapshot) => {
    setTrips({ ok: true, data: snapshot.trips })
    setInvitations({ ok: true, data: snapshot.invitations })
  })

  // The New trip button in the page header.
  const newTripButton = (
    <Button asChild>
      <Link href={NEW_TRIP_PATH}>
        <PlusIcon data-icon="inline-start" />
        New trip
      </Link>
    </Button>
  )

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="My trips"
        description={
          trips.ok && trips.data.length > 0
            ? `${countLabel(trips.data.length, "trip")} you're part of`
            : "Plan a trip and invite the people coming with you."
        }
        actions={newTripButton}
      />

      <LiveActivityBar connectionState={connectionState} />

      {invitations.ok && invitations.data.length > 0 && (
        <section
          aria-labelledby="invitations-title"
          className="flex flex-col gap-3"
        >
          <h2
            id="invitations-title"
            className="text-xs font-semibold tracking-wider uppercase"
          >
            Invitations ({invitations.data.length})
          </h2>
          <InvitationList invitations={invitations.data} />
        </section>
      )}
      {!invitations.ok && (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>
            Your invitations could not be loaded: {invitations.error}
          </AlertDescription>
        </Alert>
      )}

      {trips.ok ? (
        <TripSections trips={trips.data} />
      ) : (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Your trips could not be loaded</AlertTitle>
          <AlertDescription>{trips.error}</AlertDescription>
        </Alert>
      )}
    </div>
  )
}

// Upcoming and ongoing trips first (soonest first), then completed ones (latest first).
function TripSections({ trips }: { trips: TripSummary[] }) {
  if (trips.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <LuggageIcon />
          </EmptyMedia>
          <EmptyTitle>No trips yet</EmptyTitle>
          <EmptyDescription>
            Create a trip, then invite people to plan it with you. Trips
            you&apos;re invited to show up here once you accept.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link href={NEW_TRIP_PATH}>
              <PlusIcon data-icon="inline-start" />
              Create a trip
            </Link>
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  const upcoming = trips.filter((trip) => trip.status !== "completed")
  const past = trips.filter((trip) => trip.status === "completed").reverse()

  return (
    <>
      <TripGrid id="upcoming" title="Upcoming" trips={upcoming}>
        <Empty className="border p-8">
          <EmptyHeader>
            <EmptyDescription>
              No upcoming trips. <Link href={NEW_TRIP_PATH}>Create one</Link> to
              start planning.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </TripGrid>
      {past.length > 0 && (
        <TripGrid id="past" title="Past trips" trips={past} />
      )}
    </>
  )
}

// A titled grid of trip cards; `children` is shown instead when there are none.
function TripGrid({
  id,
  title,
  trips,
  children,
}: {
  id: string
  title: string
  trips: TripSummary[]
  children?: ReactNode
}) {
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-4">
      <h2
        id={`${id}-title`}
        className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
      >
        {title}
      </h2>
      {trips.length > 0 ? (
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {trips.map((trip) => (
            <li key={trip.id}>
              <TripCard trip={trip} />
            </li>
          ))}
        </ul>
      ) : (
        children
      )}
    </section>
  )
}
