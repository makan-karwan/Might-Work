"use client"

// Self-contained shared itinerary section (T4, issue #22 + US-13 overlap alerts).
// Supports departures-board day chapters, a connected travel-artifact timeline, and compact day cards.

import {
  useId,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react"
import {
  AlertTriangleIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  LayoutGridIcon,
  ListIcon,
  PlusIcon,
} from "lucide-react"
import { toast } from "sonner"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

import { DESTINATION_FONT } from "@/components/destination-cover"
import { ItineraryItemCard } from "@/components/itinerary/itinerary-item-card"
import {
  ItineraryItemForm,
  type ItineraryItemFormHandle,
  type SaveState,
} from "@/components/itinerary/itinerary-item-form"
import type { ItemKind, ItineraryItem } from "@/lib/itinerary"
import {
  EMPTY_DAY_LABEL,
  ITEM_KIND_LABELS,
  ITEM_KINDS,
  createEmptyDraft,
  draftFromItem,
  findConflictingItemsMap,
  formatDayNumber,
  groupItemsByDay,
  removeItemFromList,
  upsertItemInList,
  type ItemDraft,
  type ItineraryDay,
} from "@/lib/itinerary-view"
import type { TripDetails } from "@/lib/trips"

type Props = {
  trip: TripDetails
  initialItems: ItineraryItem[]
  items?: ItineraryItem[]
  onItemsChange?: Dispatch<SetStateAction<ItineraryItem[]>>
  toolbarActions?: ReactNode
}

// What a form opens with.
type FormContent =
  | { mode: "add"; draft: ItemDraft }
  | { mode: "edit"; itemId: string; itemVersion: string; draft: ItemDraft }

type ActiveForm = FormContent & {
  // Different every time a form opens, also for the same item, so a save that ends late never closes
  // a form that was opened after it.
  formKey: number
  saveState: SaveState
  // The form the member asked for, waiting until they agree to lose the changes in this one. It is
  // kept here so the question ends when this form closes, for example because it was saved after all.
  requested?: FormContent
}

type KindFilter = "all" | ItemKind

const MAX_COMPACT_PREVIEW_ITEMS = 5
const STILL_SAVING_MESSAGE =
  "Your item is still being saved. Try again in a moment."
const REQUESTED_ITEM_DELETED_MESSAGE =
  "The item you wanted to edit has been deleted. Your unsaved changes are still here."

const TIMELINE_DOT_STYLES: Record<ItemKind, string> = {
  transport: "bg-primary ring-primary/20",
  lodging: "bg-amber-500 ring-amber-500/20",
  activity: "bg-emerald-600 ring-emerald-600/20",
}

const COMPACT_DOT_STYLES: Record<ItemKind, string> = {
  transport: "bg-primary",
  lodging: "bg-amber-500",
  activity: "bg-emerald-600",
}

// A form that edits the item as it is now (US-10).
function createEditForm(item: ItineraryItem): FormContent {
  return {
    mode: "edit",
    itemId: item.id,
    itemVersion: item.updatedAt,
    draft: draftFromItem(item),
  }
}

// The form as it has to open now, because a live update can change its item after the member asked
// for it. Null when the item is gone.
function refreshForm(
  form: FormContent,
  items: readonly ItineraryItem[]
): FormContent | null {
  if (form.mode === "add") return form
  const item = items.find(({ id }) => id === form.itemId)
  return item ? createEditForm(item) : null
}

// True when the form is editing this item.
function isEditFormOf(form: ActiveForm | null, itemId: string): boolean {
  return form?.mode === "edit" && form.itemId === itemId
}

// Formats an item count with proper singular/plural wording.
function formatItemCount(count: number): string {
  return count === 1 ? "1 item" : `${count} items`
}

// Names a day "Day 2", or "Other day" when its date is outside the trip.
function formatDayName(day: ItineraryDay): string {
  return day.dayNumber ? `Day ${day.dayNumber}` : "Other day"
}

// Renders a day's heading: a button that compacts or expands the day. Screen readers hear only the
// day and date as its name; the number of items and a conflict are its description.
function DayHeading({
  day,
  hasConflict,
  isCompact,
  onToggle,
}: {
  day: ItineraryDay
  hasConflict: boolean
  isCompact: boolean
  onToggle: () => void
}) {
  const summaryId = useId()
  const dayStamp = day.dayNumber ? formatDayNumber(day.dayNumber) : "—"
  const dayName = formatDayName(day)

  return (
    <h2 className="min-w-0">
      <button
        type="button"
        aria-label={`${dayName}, ${day.label}`}
        aria-describedby={summaryId}
        aria-expanded={!isCompact}
        onClick={onToggle}
        className={cn(
          "group/day flex max-w-full items-center text-start outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isCompact ? "gap-3.5" : "gap-4"
        )}
      >
        <span
          className={cn(
            DESTINATION_FONT,
            "leading-none text-foreground/90 tabular-nums",
            isCompact ? "text-3xl sm:text-4xl" : "text-4xl sm:text-5xl"
          )}
          aria-hidden
        >
          {dayStamp}
        </span>
        <span
          className={cn("w-px shrink-0 bg-border", isCompact ? "h-8" : "h-9")}
          aria-hidden
        />
        <span className="min-w-0 space-y-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-sans text-xs font-semibold tracking-[0.2em] text-primary uppercase">
              {dayName}
            </span>
            <span id={summaryId} className="contents">
              <span className="font-sans text-xs text-muted-foreground">
                <span aria-hidden>·</span> {formatItemCount(day.items.length)}
              </span>
              {hasConflict && (
                <Badge
                  variant="outline"
                  className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  <AlertTriangleIcon className="size-3" aria-hidden />
                  Conflict
                </Badge>
              )}
            </span>
          </span>
          <span className="block truncate text-base font-medium text-foreground group-hover/day:text-primary">
            {day.label}
          </span>
        </span>
      </button>
    </h2>
  )
}

// Renders a full-width, taller compact summary card with items stacked vertically under the day header.
function CompactDayCard({
  day,
  visibleItems,
  dayHasConflict,
  conflictsById,
  kindFilter,
  onExpand,
  onAdd,
}: {
  day: ItineraryDay
  visibleItems: readonly ItineraryItem[]
  dayHasConflict: boolean
  conflictsById: Map<string, ItineraryItem[]>
  kindFilter: KindFilter
  onExpand: () => void
  onAdd: () => void
}) {
  const previewItems = visibleItems.slice(0, MAX_COMPACT_PREVIEW_ITEMS)
  const hiddenCount = visibleItems.length - previewItems.length

  return (
    <article
      className={cn(
        "flex min-h-[16vh] flex-col justify-between gap-4 border bg-card p-5 transition-all hover:border-foreground/25 hover:shadow-sm sm:min-h-[18vh] sm:p-6",
        dayHasConflict ? "border-amber-500/70" : "border-border"
      )}
    >
      {/* Top row: day number, date, conflict badge and Expand / Add buttons. */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <DayHeading
          day={day}
          hasConflict={dayHasConflict}
          isCompact
          onToggle={onExpand}
        />

        <div className="flex shrink-0 items-center gap-1.5">
          <Button type="button" size="xs" variant="ghost" onClick={onExpand}>
            <ChevronRightIcon className="size-3.5" aria-hidden />
            Expand
          </Button>
          {day.dayNumber !== null && (
            <Button type="button" size="xs" variant="outline" onClick={onAdd}>
              <PlusIcon className="size-3" aria-hidden />
              Add
            </Button>
          )}
        </div>
      </div>

      {/* Stacked vertical list of itinerary items directly underneath the day header. */}
      <div className="border-t border-border/60 pt-3">
        {previewItems.length > 0 ? (
          <ul className="space-y-2">
            {previewItems.map((item) => {
              const hasClash = conflictsById.has(item.id)
              const subtitle =
                item.kind === "transport" && item.from && item.to
                  ? `${item.from} → ${item.to}`
                  : item.location

              return (
                <li
                  key={item.id}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border px-3 py-2 text-sm text-foreground",
                    hasClash
                      ? "border-amber-500/50 bg-amber-500/10"
                      : "border-border/80 bg-muted/30"
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      aria-hidden
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        hasClash
                          ? "bg-amber-500"
                          : COMPACT_DOT_STYLES[item.kind]
                      )}
                    />
                    <span className="shrink-0 font-sans text-xs font-medium text-muted-foreground tabular-nums">
                      {item.startTime} – {item.endTime}
                    </span>
                    <span className="min-w-0 truncate font-medium">
                      {item.title}
                    </span>
                    {subtitle && (
                      <span className="hidden truncate text-xs text-muted-foreground sm:inline">
                        · {subtitle}
                      </span>
                    )}
                  </div>

                  <span className="shrink-0 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                    {ITEM_KIND_LABELS[item.kind]}
                  </span>
                </li>
              )
            })}
            {hiddenCount > 0 && (
              <li>
                <Button
                  type="button"
                  size="xs"
                  variant="link"
                  onClick={onExpand}
                  className="px-0 text-xs"
                >
                  +{hiddenCount} more {hiddenCount === 1 ? "item" : "items"}
                </Button>
              </li>
            )}
          </ul>
        ) : day.items.length > 0 ? (
          <p className="text-sm text-muted-foreground">
            No {ITEM_KIND_LABELS[kindFilter as ItemKind].toLowerCase()} items on
            this day.
          </p>
        ) : (
          <p className="font-sans text-xs tracking-wider text-muted-foreground uppercase">
            {EMPTY_DAY_LABEL}
          </p>
        )}
      </div>
    </article>
  )
}

export function ItinerarySection({
  trip,
  initialItems,
  items: controlledItems,
  onItemsChange,
  toolbarActions,
}: Props) {
  const [internalItems, setInternalItems] =
    useState<ItineraryItem[]>(initialItems)
  const items = controlledItems ?? internalItems
  const setItems = onItemsChange ?? setInternalItems
  const [kindFilter, setKindFilter] = useState<KindFilter>("all")
  const [collapsedDates, setCollapsedDates] = useState<string[]>([])
  const [activeForm, setActiveForm] = useState<ActiveForm | null>(null)
  const [statusMessage, setStatusMessage] = useState("")
  const formPanelRef = useRef<HTMLDivElement>(null)
  const openFormRef = useRef<ItineraryItemFormHandle>(null)
  // How many forms were opened so far, which gives each of them its own key.
  const openedForms = useRef(0)

  const tripBounds = { startDate: trip.startDate, endDate: trip.endDate }
  const allDays = groupItemsByDay(trip.startDate, trip.endDate, items)
  const conflictsById = findConflictingItemsMap(items)
  const conflictCount = conflictsById.size

  const collapsedSet = new Set(collapsedDates)
  const allDaysCompact =
    allDays.length > 0 && allDays.every((day) => collapsedSet.has(day.date))

  // Scrolls the form into view when opened from lower down in the timeline.
  function focusFormPanel() {
    requestAnimationFrame(() => {
      formPanelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      })
    })
  }

  // Collapses or expands a single day card.
  function toggleDayCollapsed(date: string) {
    setCollapsedDates((current) =>
      current.includes(date)
        ? current.filter((existing) => existing !== date)
        : [...current, date]
    )
  }

  // Ensures a day is expanded (used when adding/editing an item on a collapsed day).
  function expandDay(date: string) {
    setCollapsedDates((current) =>
      current.filter((existing) => existing !== date)
    )
  }

  // Switches between all days compacted into a grid of small cards and all days expanded.
  function toggleCompactAll() {
    if (allDaysCompact) {
      setCollapsedDates([])
      return
    }
    setCollapsedDates(allDays.map((day) => day.date))
  }

  // Shows a form on its trip day, in place of any other form.
  function showForm(form: FormContent) {
    openFormRef.current?.abandonSave()
    openedForms.current += 1
    setStatusMessage("")
    expandDay(form.draft.date)
    setActiveForm({
      ...form,
      formKey: openedForms.current,
      saveState: "idle",
    })
    focusFormPanel()
  }

  // Closes the open form without asking (X and Cancel), also while a slow save is running.
  function closeForm() {
    openFormRef.current?.abandonSave()
    setActiveForm(null)
  }

  // Opens the question about the form the member asked for, or closes it again.
  function setRequestedForm(requested: FormContent | undefined) {
    setActiveForm((current) => current && { ...current, requested })
  }

  // Shows a form, but never loses what is in the open one unseen: a save in progress has to finish
  // first, so its error can still be shown, and unsaved changes are only discarded after asking. A
  // save that takes too long may never finish, so from then on the member is asked too.
  function requestForm(form: FormContent) {
    if (activeForm?.saveState === "saving") {
      toast.info(STILL_SAVING_MESSAGE)
      return
    }
    if (!openFormRef.current?.hasUnsavedChanges) {
      showForm(form)
      return
    }
    // Edit on the card of the item that is already being edited: there is nothing to replace.
    if (form.mode === "edit" && isEditFormOf(activeForm, form.itemId)) {
      focusFormPanel()
      return
    }
    setRequestedForm(form)
  }

  // Discards the open form's changes for the form the member asked for. When that form cannot open
  // any more, nothing is discarded.
  function discardChanges() {
    if (!activeForm?.requested) return
    setRequestedForm(undefined)
    const form = refreshForm(activeForm.requested, items)
    if (!form) {
      toast.info(REQUESTED_ITEM_DELETED_MESSAGE)
      return
    }
    showForm(form)
  }

  // Opens the form to add a new item, pre-filling the chosen trip day.
  function openAddForm(date: string) {
    requestForm({ mode: "add", draft: createEmptyDraft(date) })
  }

  // Opens the form pre-populated with an existing item for editing (US-10).
  function openEditForm(item: ItineraryItem) {
    requestForm(createEditForm(item))
  }

  // Applies an added or updated item to the list, reveals its day, and closes the form it was saved
  // from. Another form can be open by then: the member can close a form while a slow save is running.
  function handleSaved(
    saved: ItineraryItem,
    mode: "add" | "edit",
    formKey: number
  ) {
    setItems((current) => upsertItemInList(current, saved))
    expandDay(saved.date)
    setActiveForm((current) => (current?.formKey === formKey ? null : current))
    setStatusMessage(
      mode === "edit"
        ? `Updated "${saved.title}".`
        : `Added "${saved.title}" to the itinerary.`
    )
  }

  // Removes a deleted item and closes the edit form if that item is open. Another form can be open by
  // then: a live update can remove the item's card before the answer to the delete arrives.
  function handleDeleted(deleted: ItineraryItem) {
    const openForm = openFormRef.current
    if (openForm?.itemId === deleted.id) {
      openForm.abandonSave({ isItemDeleted: true })
    }
    setItems((current) => removeItemFromList(current, deleted.id))
    setActiveForm((current) =>
      isEditFormOf(current, deleted.id) ? null : current
    )
    setStatusMessage(`Deleted "${deleted.title}" from the itinerary.`)
  }

  return (
    <section aria-label="Shared itinerary" className="space-y-8">
      {/* Toolbar: category filter pills, compact/expand toggle and primary Add item action. */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div
          role="group"
          aria-label="Filter items by category"
          className="flex flex-wrap items-center gap-2"
        >
          <Button
            type="button"
            size="xs"
            variant={kindFilter === "all" ? "default" : "outline"}
            aria-pressed={kindFilter === "all"}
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
                aria-pressed={kindFilter === kind}
                onClick={() => setKindFilter(kind)}
              >
                {ITEM_KIND_LABELS[kind]} ({count})
              </Button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {allDays.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={toggleCompactAll}
            >
              {allDaysCompact ? (
                <>
                  <ListIcon className="size-3.5" aria-hidden />
                  Expand days
                </>
              ) : (
                <>
                  <LayoutGridIcon className="size-3.5" aria-hidden />
                  Compact days
                </>
              )}
            </Button>
          )}

          {toolbarActions}

          <Button
            type="button"
            size="sm"
            onClick={() => openAddForm(trip.startDate)}
          >
            <PlusIcon className="size-4" aria-hidden />
            Add item
          </Button>
        </div>
      </div>

      {/* Scheduling conflict overview banner when any items overlap (US-13). */}
      {conflictCount > 0 && (
        <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-900 after:bg-amber-500 dark:text-amber-200">
          <AlertTriangleIcon />
          <AlertTitle>Scheduling conflicts detected</AlertTitle>
          <AlertDescription className="text-amber-900/90 dark:text-amber-200/90">
            {conflictCount} itinerary items overlap on the same day. Review the
            highlighted cards below to resolve double-booked times.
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
      <div ref={formPanelRef} tabIndex={-1} className="outline-none">
        {activeForm && (
          <ItineraryItemForm
            key={activeForm.formKey}
            ref={openFormRef}
            tripId={trip.id}
            bounds={tripBounds}
            existingItems={items}
            mode={activeForm.mode}
            itemId={activeForm.mode === "edit" ? activeForm.itemId : undefined}
            itemVersion={
              activeForm.mode === "edit" ? activeForm.itemVersion : undefined
            }
            initialDraft={activeForm.draft}
            onSaved={(item, mode) =>
              handleSaved(item, mode, activeForm.formKey)
            }
            onItemsLoaded={setItems}
            onSaveStateChange={(saveState) =>
              setActiveForm((current) =>
                current?.formKey === activeForm.formKey
                  ? { ...current, saveState }
                  : current
              )
            }
            onCancel={closeForm}
          />
        )}
      </div>

      <AlertDialog
        open={activeForm?.requested !== undefined}
        onOpenChange={(open) => {
          if (!open) setRequestedForm(undefined)
        }}
      >
        <AlertDialogContent
          // Continue at the open form instead of at the top of the page, or at the message above it
          // when the question closed because the item was saved after all.
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            formPanelRef.current?.focus({ preventScroll: true })
            focusFormPanel()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              {activeForm?.saveState === "slow"
                ? "Your item is still being saved, but it is taking longer than usual. If you open another form, the item may or may not be saved, and you can no longer copy what you typed."
                : "The form you have open has changes that are not saved. They will be lost if you open another one."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={discardChanges}>
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Keep days full-width inside the page container, tightening vertical rhythm when all are compacted. */}
      <div className={allDaysCompact ? "space-y-4" : "space-y-8"}>
        {allDays.map((day) => {
          const visibleItems =
            kindFilter === "all"
              ? day.items
              : day.items.filter((item) => item.kind === kindFilter)
          const hasAnyItems = day.items.length > 0
          const dayHasConflict = day.items.some((item) =>
            conflictsById.has(item.id)
          )
          const isCollapsed = collapsedSet.has(day.date)

          if (isCollapsed) {
            return (
              <CompactDayCard
                key={day.date}
                day={day}
                visibleItems={visibleItems}
                dayHasConflict={dayHasConflict}
                conflictsById={conflictsById}
                kindFilter={kindFilter}
                onExpand={() => toggleDayCollapsed(day.date)}
                onAdd={() => openAddForm(day.date)}
              />
            )
          }

          const dayName = formatDayName(day)

          return (
            <section
              key={day.date}
              aria-label={`${dayName} ${day.label}`}
              className="space-y-4"
            >
              {/* Swiss editorial day chapter header with per-day collapse toggle. */}
              <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-foreground/15 pb-3">
                <DayHeading
                  day={day}
                  hasConflict={dayHasConflict}
                  isCompact={false}
                  onToggle={() => toggleDayCollapsed(day.date)}
                />

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => toggleDayCollapsed(day.date)}
                    aria-label={`Compact ${dayName}`}
                  >
                    <ChevronDownIcon className="size-3.5" aria-hidden />
                    Compact
                  </Button>

                  {day.dayNumber !== null && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => openAddForm(day.date)}
                    >
                      <PlusIcon className="size-3" aria-hidden />
                      Add to Day {day.dayNumber}
                    </Button>
                  )}
                </div>
              </div>

              {/* Chronological timeline of travel artifact cards. */}
              {visibleItems.length > 0 ? (
                <ol className="relative space-y-4 md:space-y-5">
                  {visibleItems.map((item, index) => {
                    const isLast = index === visibleItems.length - 1
                    const clashes = conflictsById.get(item.id)
                    const itemHasConflict = Boolean(clashes?.length)

                    return (
                      <li
                        key={item.id}
                        className="relative md:grid md:grid-cols-[5.5rem_minmax(0,1fr)] md:gap-4"
                      >
                        {/* Desktop time rail and connecting spine. */}
                        <div className="relative hidden flex-col items-end pe-5 pt-4 md:flex">
                          <span className="font-sans text-xs font-semibold text-foreground tabular-nums">
                            {item.startTime}
                          </span>
                          <span className="font-sans text-[10px] text-muted-foreground tabular-nums">
                            {item.endTime}
                          </span>

                          {/* Vertical connecting line along the right edge of the time rail. */}
                          {!isLast && (
                            <span
                              aria-hidden
                              className={cn(
                                "absolute top-8 right-1 -bottom-5 w-px",
                                itemHasConflict
                                  ? "bg-amber-500/60"
                                  : "bg-border"
                              )}
                            />
                          )}

                          {/* Category-colored timeline node dot. */}
                          <span
                            aria-hidden
                            className={cn(
                              "absolute top-5 right-0 size-2.5 rounded-full ring-4",
                              itemHasConflict
                                ? "bg-amber-500 ring-amber-500/25"
                                : TIMELINE_DOT_STYLES[item.kind]
                            )}
                          />
                        </div>

                        <div className="min-w-0">
                          <ItineraryItemCard
                            item={item}
                            stopIndex={index + 1}
                            overlappingItems={clashes}
                            isEditing={isEditFormOf(activeForm, item.id)}
                            onEdit={openEditForm}
                            onDeleted={handleDeleted}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ol>
              ) : hasAnyItems ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border border-dashed border-border bg-muted/20 px-4 py-4 text-sm text-muted-foreground">
                  <p>
                    No {ITEM_KIND_LABELS[kindFilter as ItemKind].toLowerCase()}{" "}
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
                <div className="flex flex-wrap items-center justify-between gap-3 border border-dashed border-border bg-muted/15 px-5 py-6">
                  <p className="font-sans text-xs tracking-wider text-muted-foreground uppercase">
                    {EMPTY_DAY_LABEL}
                  </p>
                  {day.dayNumber !== null && (
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => openAddForm(day.date)}
                    >
                      <PlusIcon className="size-3" aria-hidden />
                      Plan Day {day.dayNumber}
                    </Button>
                  )}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </section>
  )
}
