"use client"

// Live-updating shared itinerary page body: syncs banner status, member count and items every 5s.

import { useState } from "react"
import Link from "next/link"
import {
  CalendarDaysIcon,
  FileDownIcon,
  MapPinIcon,
  UsersIcon,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"

import { ItinerarySection } from "@/components/itinerary/itinerary-section"
import { InviteMembersDialog } from "@/components/trip/invite-members-dialog"
import { LiveActivityBar } from "@/components/trip/live-activity-bar"
import { useTripLiveUpdates } from "@/hooks/use-trip-live-updates"
import { listTripInvitations, type TripInvitation } from "@/lib/invitations"
import type { ItineraryItem } from "@/lib/itinerary"
import { formatTripDateRange, listTripDates } from "@/lib/itinerary-view"
import { applyLiveTripChanges, deriveLiveTripStatus } from "@/lib/live-updates"
import { itineraryExportPath } from "@/lib/paths"
import type { Result } from "@/lib/result"
import type { TripChanges } from "@/lib/trip-changes"
import { countLabel, TRIP_STATUS_LABELS } from "@/lib/trip-display"
import type { TripDetails } from "@/lib/trips"

type Props = {
  initialTrip: TripDetails
  initialItems: ItineraryItem[]
  initialInvitations: Result<TripInvitation[]>
  currentUserId: string
  initialCursor?: number
}

// Renders the live activity bar, trip summary banner and shared itinerary timeline.
export function TripItineraryLive({
  initialTrip,
  initialItems,
  initialInvitations,
  currentUserId,
  initialCursor,
}: Props) {
  const [trip, setTrip] = useState<TripDetails>(initialTrip)
  const [items, setItems] = useState<ItineraryItem[]>(initialItems)
  const [invitations, setInvitations] =
    useState<Result<TripInvitation[]>>(initialInvitations)

  // Merges incremental 5-second poll payloads into local trip, invitation and item state.
  function handleChanges(changes: TripChanges) {
    if (changes.items) {
      setItems(changes.items)
    }
    if (changes.invitations) {
      setInvitations({ ok: true, data: changes.invitations })
    }
    if (changes.members || changes.invitations || changes.items) {
      const knownPending = invitations.ok ? invitations.data.length : undefined
      setTrip((current) => applyLiveTripChanges(current, changes, knownPending))
    }
  }

  const {
    connectionState,
    recentLog,
    clearRecentLog,
    applyLocalChange,
    loadLatest,
  } = useTripLiveUpdates({
    tripId: trip.id,
    initialCursor,
    onChanges: handleChanges,
  })

  // Reloads pending invitations and updates the trip status badge after sending an invite.
  function handleInvited() {
    void (async () => {
      const result = await loadLatest(
        () => listTripInvitations(trip.id),
        "invitations"
      )
      if (!result.ok) return

      setInvitations(result)
      setTrip((current) => ({
        ...current,
        status: deriveLiveTripStatus(
          current.status,
          current.members.length,
          result.data.length
        ),
      }))
    })()
  }

  const dayCount = listTripDates(trip.startDate, trip.endDate).length
  const dayLabel = countLabel(dayCount, "day")
  const memberLabel = countLabel(trip.memberCount, "member")

  return (
    <div className="space-y-6">
      <LiveActivityBar
        connectionState={connectionState}
        recentLog={recentLog}
        onClearLog={clearRecentLog}
      />

      {/* Trip summary banner above the shared itinerary. */}
      <header className="space-y-3 border border-border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold tracking-widest text-primary uppercase">
            Shared Itinerary
          </p>
          <span className="border border-border bg-muted/50 px-2.5 py-0.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {TRIP_STATUS_LABELS[trip.status]}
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
        items={items}
        onItemsChange={(change) => applyLocalChange(items, setItems, change)}
        toolbarActions={
          <>
            {/* US-19: one click opens the printable itinerary and its "Save as PDF" dialog. */}
            <Button size="sm" variant="outline" asChild>
              <Link href={itineraryExportPath(trip.id)}>
                <FileDownIcon className="size-3.5" aria-hidden />
                Export PDF
              </Link>
            </Button>
            <InviteMembersDialog
              trip={trip}
              currentUserId={currentUserId}
              invitations={invitations}
              onInvited={handleInvited}
            />
          </>
        }
      />
    </div>
  )
}
