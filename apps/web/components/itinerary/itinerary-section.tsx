"use client"

// Self-contained shared itinerary section (T4, issue #22: US-09, US-10, US-11, US-12, US-14).
// Works both on /trips/[tripId]/itinerary and inside a future tab on /trips/[tripId].

import { useRef, useState } from "react"
import { AlertTriangleIcon, CalendarDaysIcon, PlusIcon } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

import { ItineraryItemCard } from "@/components/itinerary/itinerary-item-card"
import { ItineraryItemForm } from "@/components/itinerary/itinerary-item-form"
import type { ItemKind, ItineraryItem } from "@/lib/itinerary"
import {
  EMPTY_DAY_LABEL,
  ITEM_KIND_LABELS,
  ITEM_KINDS,
  createEmptyDraft,
  draftFromItem,
  findConflictingItemsMap,
  groupItemsByDay,
  removeItemFromList,
  upsertItemInList,
  type ItemDraft,
} from "@/lib/itinerary-view"
import type { TripDetails } from "@/lib/trips"

type Props = {
  trip: TripDetails
  initialItems: ItineraryItem[]
}

type ActiveForm =
  | { mode: "add"; draft: ItemDraft; formKey: string }
  | { mode: "edit"; itemId: string; draft: ItemDraft; formKey: string }

type KindFilter = "all" | ItemKind

// Formats an item count with proper singular/plural wording.
function formatItemCount(count: number): string {
  return count === 1 ? "1 item" : `${count} items`
}

export function ItinerarySection({ trip, initialItems }: Props) {
  const [items, setItems] = useState<ItineraryItem[]>(initialItems)
  const [kindFilter, setKindFilter] = useState<KindFilter>("all")
  const [activeForm, setActiveForm] = useState<ActiveForm | null>(null)
  const [statusMessage, setStatusMessage] = useState("")
  const formPanelRef = useRef<HTMLDivElement>(null)

  const tripBounds = { startDate: trip.startDate, endDate: trip.endDate }
  const allDays = groupItemsByDay(trip.startDate, trip.endDate, items)
  const conflictsById = findConflictingItemsMap(items)
  const conflictCount = conflictsById.size

  // Scrolls the form into view when opened from lower down in the timeline.
  function focusFormPanel() {
    requestAnimationFrame(() => {
      formPanelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      })
    })
  }

  // Opens the form to add a new item, pre-filling the chosen trip day.
  function openAddForm(date: string) {
    setStatusMessage("")
    setActiveForm({
      mode: "add",
      draft: createEmptyDraft(date),
      formKey: `add-${date}-${Date.now()}`,
    })
    focusFormPanel()
  }

  // Opens the form pre-populated with an existing item for editing (US-10).
  function openEditForm(item: ItineraryItem) {
    setStatusMessage("")
    setActiveForm({
      mode: "edit",
      itemId: item.id,
      draft: draftFromItem(item),
      formKey: `edit-${item.id}-${item.updatedAt}`,
    })
    focusFormPanel()
  }

  // Applies an added or updated item to the list and closes the form.
  function handleSaved(saved: ItineraryItem, mode: "add" | "edit") {
    setItems((current) => upsertItemInList(current, saved))
    setActiveForm(null)
    setStatusMessage(
      mode === "edit"
        ? `Updated "${saved.title}".`
        : `Added "${saved.title}" to the itinerary.`
    )
  }

  // Removes a deleted item and closes the edit form if that item was open.
  function handleDeleted(deleted: ItineraryItem) {
    setItems((current) => removeItemFromList(current, deleted.id))
    if (activeForm?.mode === "edit" && activeForm.itemId === deleted.id) {
      setActiveForm(null)
    }
    setStatusMessage(`Deleted "${deleted.title}" from the itinerary.`)
  }

  return (
    <section aria-label="Shared itinerary" className="space-y-6">
      {/* Toolbar: item total, category filters and primary Add item button. */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant={kindFilter === "all" ? "default" : "outline"}
            onClick={() => setKindFilter("all")}
          >
            All ({items.length})
          </Button>
          {ITEM_KINDS.map((kind) => {
            const count = items.filter((item) => item.kind === kind).length
            return (
              <Button
                key={kind}
                type="button"
                size="xs"
                variant={kindFilter === kind ? "default" : "outline"}
                onClick={() => setKindFilter(kind)}
              >
                {ITEM_KIND_LABELS[kind]} ({count})
              </Button>
            )
          })}
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => openAddForm(trip.startDate)}
        >
          <PlusIcon className="size-4" aria-hidden />
          Add item
        </Button>
      </div>

      {/* Scheduling conflict overview banner when any items overlap (US-13). */}
      {conflictCount > 0 && (
        <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-900 after:bg-amber-500 dark:text-amber-200">
          <AlertTriangleIcon />
          <AlertTitle>Scheduling conflicts detected</AlertTitle>
          <AlertDescription className="text-amber-900/90 dark:text-amber-200/90">
            {conflictCount} itinerary items overlap on the same day. Review the
            highlighted items below to resolve double-booked times.
          </AlertDescription>
        </Alert>
      )}

      {/* Status message after adding, editing or deleting an item. */}
      {statusMessage && (
        <Alert role="status">
          <AlertDescription>{statusMessage}</AlertDescription>
        </Alert>
      )}

      {/* Collapsible add/edit panel. */}
      <div ref={formPanelRef}>
        {activeForm && (
          <ItineraryItemForm
            key={activeForm.formKey}
            tripId={trip.id}
            bounds={tripBounds}
            existingItems={items}
            mode={activeForm.mode}
            itemId={activeForm.mode === "edit" ? activeForm.itemId : undefined}
            initialDraft={activeForm.draft}
            onSaved={handleSaved}
            onCancel={() => setActiveForm(null)}
          />
        )}
      </div>

      {/* Day-by-day chronological schedule (US-12). */}
      <div className="space-y-4">
        {allDays.map((day) => {
          const visibleItems =
            kindFilter === "all"
              ? day.items
              : day.items.filter((item) => item.kind === kindFilter)
          const hasAnyItems = day.items.length > 0
          const dayHasConflict = day.items.some((item) =>
            conflictsById.has(item.id)
          )
          const dayPrefix = day.dayNumber ? `Day ${day.dayNumber}` : "Other day"

          return (
            <Card key={day.date} size="sm">
              <CardHeader className="border-b">
                <CardTitle>
                  <h2 className="flex flex-wrap items-center gap-2 text-base">
                    <CalendarDaysIcon
                      className="size-4 text-primary"
                      aria-hidden
                    />
                    <span>{dayPrefix}</span>
                    <span className="font-normal text-muted-foreground">
                      · {day.label}
                    </span>
                    {dayHasConflict && (
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                      >
                        <AlertTriangleIcon className="size-3" aria-hidden />
                        Conflict
                      </Badge>
                    )}
                  </h2>
                </CardTitle>
                <CardDescription>
                  {formatItemCount(day.items.length)}
                </CardDescription>
                {day.dayNumber !== null && (
                  <CardAction>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => openAddForm(day.date)}
                    >
                      <PlusIcon className="size-3" aria-hidden />
                      Add to Day {day.dayNumber}
                    </Button>
                  </CardAction>
                )}
              </CardHeader>

              <CardContent>
                {visibleItems.length > 0 ? (
                  <ul className="space-y-3">
                    {visibleItems.map((item) => (
                      <li key={item.id}>
                        <ItineraryItemCard
                          item={item}
                          overlappingItems={conflictsById.get(item.id)}
                          isEditing={
                            activeForm?.mode === "edit" &&
                            activeForm.itemId === item.id
                          }
                          onEdit={openEditForm}
                          onDeleted={handleDeleted}
                        />
                      </li>
                    ))}
                  </ul>
                ) : hasAnyItems ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm text-muted-foreground">
                    <p>
                      No{" "}
                      {ITEM_KIND_LABELS[kindFilter as ItemKind].toLowerCase()}{" "}
                      items on this day.
                    </p>
                    <Button
                      type="button"
                      size="xs"
                      variant="link"
                      onClick={() => setKindFilter("all")}
                    >
                      Show all
                    </Button>
                  </div>
                ) : (
                  <p className="py-2 text-sm text-muted-foreground">
                    {EMPTY_DAY_LABEL}
                  </p>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </section>
  )
}
