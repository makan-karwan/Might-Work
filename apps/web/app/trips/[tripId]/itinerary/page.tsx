import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { cache } from "react"
import {
  ArrowLeftIcon,
  CalendarDaysIcon,
  MapPinIcon,
  UsersIcon,
} from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"

import { ItinerarySection } from "@/components/itinerary/itinerary-section"
import { InviteMembersDialog } from "@/components/trip/invite-members-dialog"
import { getCurrentUser } from "@/lib/accounts"
import { loadItineraryPageData } from "@/lib/itinerary-page"
import { formatTripDateRange, listTripDates } from "@/lib/itinerary-view"
import { NOT_LOGGED_IN } from "@/lib/result"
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

// Shared trip itinerary page (T4, issue #22: US-09, US-10, US-11, US-12, US-14).
export default async function TripItineraryPage({ params }: Props) {
  const { tripId } = await params
  const [result, user] = await Promise.all([
    loadItinerary(tripId),
    getCurrentUser(),
  ])

  if (!result.ok) {
    if (result.error === NOT_LOGGED_IN) {
      const next = `/trips/${encodeURIComponent(tripId)}/itinerary`
      redirect(`/accounts?next=${encodeURIComponent(next)}`)
    }
    if (result.error === TRIP_NOT_FOUND) notFound()
    return <ItineraryLoadError message={result.error} />
  }

  const { trip, items } = result.data
  const dayCount = listTripDates(trip.startDate, trip.endDate).length
  const dayLabel = dayCount === 1 ? "1 day" : `${dayCount} days`
  const memberLabel =
    trip.memberCount === 1 ? "1 member" : `${trip.memberCount} members`

  return (
    <main className="min-h-svh bg-muted/40 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Button asChild variant="ghost" size="sm" className="-ms-4">
            <Link href={`/trips/${encodeURIComponent(trip.id)}`}>
              <ArrowLeftIcon className="size-3.5" aria-hidden />
              Back to trip
            </Link>
          </Button>
        </div>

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
          toolbarActions={
            user ? (
              <InviteMembersDialog trip={trip} currentUserId={user.id} />
            ) : null
          }
        />
      </div>
    </main>
  )
}

function ItineraryLoadError({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-12 sm:px-6">
      <Alert variant="destructive">
        <AlertTitle role="heading" aria-level={1}>
          Itinerary unavailable
        </AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    </main>
  )
}
