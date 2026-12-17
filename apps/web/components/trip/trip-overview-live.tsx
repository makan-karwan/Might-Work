"use client"

// Live-updating trip overview body: syncs members, invitations, expenses, items and status every 5
// seconds.

import { useRef, useState } from "react"
import Link from "next/link"
import { CircleAlertIcon } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"

import { ItinerarySection } from "@/components/itinerary/itinerary-section"
import { ExpensesOverview } from "@/components/trip/expenses-overview"
import { InviteMembersDialog } from "@/components/trip/invite-members-dialog"
import { LiveActivityBar } from "@/components/trip/live-activity-bar"
import { TripHeader } from "@/components/trip/trip-header"
import { useTripLiveUpdates } from "@/hooks/use-trip-live-updates"
import { listExpenses, type Expense } from "@/lib/expenses"
import { listTripInvitations, type TripInvitation } from "@/lib/invitations"
import { listItems, type ItineraryItem } from "@/lib/itinerary"
import { applyLiveTripChanges, deriveLiveTripStatus } from "@/lib/live-updates"
import { itineraryPath } from "@/lib/paths"
import type { Result } from "@/lib/result"
import type { TripChanges } from "@/lib/trip-changes"
import type { TripDetails } from "@/lib/trips"

type Props = {
  initialTrip: TripDetails
  initialInvitations: Result<TripInvitation[]>
  initialItemsResult: Result<ItineraryItem[]>
  initialExpenses: Result<Expense[]>
  currentUserId: string
  initialCursor?: number
}

// Renders the trip header, live activity bar, expenses at a glance and shared itinerary with 5-second
// auto-refresh.
export function TripOverviewLive({
  initialTrip,
  initialInvitations,
  initialItemsResult,
  initialExpenses,
  currentUserId,
  initialCursor,
}: Props) {
  const [trip, setTrip] = useState<TripDetails>(initialTrip)
  const [invitations, setInvitations] =
    useState<Result<TripInvitation[]>>(initialInvitations)
  const [items, setItems] = useState<ItineraryItem[]>(
    initialItemsResult.ok ? initialItemsResult.data : []
  )
  const [itemsError, setItemsError] = useState<string | null>(
    initialItemsResult.ok ? null : initialItemsResult.error
  )
  const [expenses, setExpenses] = useState<Result<Expense[]>>(initialExpenses)
  const reloadingLists = useRef(new Set<string>())

  // Merges incremental 5-second poll payloads into local trip, invitation, expense and item state.
  function handleChanges(changes: TripChanges) {
    if (changes.items) {
      setItems(changes.items)
      setItemsError(null)
    } else if (itemsError) {
      void reloadItems()
    }
    if (changes.expenses) {
      setExpenses({ ok: true, data: changes.expenses })
    } else if (!expenses.ok) {
      void reloadExpenses()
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

  // Loads a list again after it could not be loaded, one load of each list at a time. Polls only
  // bring lists that changed, so every poll without this one tries once more, until it works.
  async function reload<T>(
    list: "items" | "expenses",
    load: () => Promise<Result<T>>,
    show: (data: T) => void
  ) {
    if (reloadingLists.current.has(list)) return
    reloadingLists.current.add(list)
    const result = await loadLatest(load, list)
    reloadingLists.current.delete(list)
    if (result.ok) show(result.data)
  }

  function reloadItems() {
    return reload(
      "items",
      () => listItems(trip.id),
      (data) => {
        setItems(data)
        setItemsError(null)
      }
    )
  }

  function reloadExpenses() {
    return reload(
      "expenses",
      () => listExpenses(trip.id),
      (data) => setExpenses({ ok: true, data })
    )
  }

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

  return (
    <div className="flex flex-col gap-8">
      <LiveActivityBar
        connectionState={connectionState}
        recentLog={recentLog}
        onClearLog={clearRecentLog}
      />
      <TripHeader trip={trip} />
      <ExpensesOverview trip={trip} expenses={expenses} />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-xl font-semibold tracking-wider uppercase">
            Itinerary
          </h2>
          <Button asChild size="xs" variant="outline">
            <Link href={itineraryPath(trip.id)}>Open full itinerary view</Link>
          </Button>
        </div>
        {itemsError ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>Itinerary could not be loaded</AlertTitle>
            <AlertDescription>{itemsError}</AlertDescription>
          </Alert>
        ) : (
          <ItinerarySection
            trip={trip}
            initialItems={items}
            items={items}
            onItemsChange={(change) =>
              applyLocalChange(items, setItems, change)
            }
            toolbarActions={
              <InviteMembersDialog
                trip={trip}
                currentUserId={currentUserId}
                invitations={invitations}
                onInvited={handleInvited}
              />
            }
          />
        )}
      </div>
    </div>
  )
}
