"use client"

// Form for adding (US-09) and editing (US-10) itinerary items, including notes and links (US-14).

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type FormEvent,
  type Ref,
} from "react"
import {
  AlertTriangleIcon,
  BedDoubleIcon,
  ClockIcon,
  CompassIcon,
  HourglassIcon,
  PlaneIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Input } from "@workspace/ui/components/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
import { Label } from "@workspace/ui/components/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Textarea } from "@workspace/ui/components/textarea"

import { TripDateField } from "@/components/itinerary/trip-date-field"
import {
  addItem,
  listItems,
  updateItem,
  type ItemInput,
  type ItemKind,
  type ItineraryItem,
  type TransportMode,
} from "@/lib/itinerary"
import {
  hasUnsavedChanges,
  mergeDrafts,
  type FieldClash,
} from "@/lib/item-merge"
import {
  ITEM_KIND_LABELS,
  ITEM_KINDS,
  MAX_TEXT_LENGTH,
  MAX_TITLE_LENGTH,
  TRANSPORT_MODE_LABELS,
  TRANSPORT_MODES,
  areOverlapsConfirmed,
  draftFromItem,
  findOverlappingItems,
  formatOverlapSummary,
  normalizeTimeInput,
  validateItemDraft,
  type ItemDraft,
  type TripDateBounds,
} from "@/lib/itinerary-view"
import { failure, type Result } from "@/lib/result"

// "slow" once a save has taken SLOW_SAVE_MS.
export type SaveState = "idle" | "saving" | "slow"

// What the page has to know about the open form before it opens another one in its place.
export type ItineraryItemFormHandle = {
  // Undefined when the form adds an item.
  itemId: string | undefined
  hasUnsavedChanges: boolean
  // The page calls this before it removes the form.
  abandonSave: (options?: { isItemDeleted: boolean }) => void
}

// A save that is running. A server function cannot be aborted, so a save can outlive its form.
type RunningSave = {
  title: string
  slowTimer: ReturnType<typeof setTimeout>
  // True once addItem or updateItem was called. Before that, nothing can have been saved.
  isSent: boolean
  isFormGone: boolean
  // True when the save must not go on, and the member needs no more messages about it.
  isAbandoned: boolean
}

type Props = {
  ref?: Ref<ItineraryItemFormHandle>
  tripId: string
  bounds: TripDateBounds
  existingItems: readonly ItineraryItem[]
  mode: "add" | "edit"
  itemId?: string
  // The edited item's `updatedAt` when the form was opened.
  itemVersion?: string
  initialDraft: ItemDraft
  onSaved: (item: ItineraryItem, mode: "add" | "edit") => void
  // The trip's latest items, loaded again before saving, so the page can show them.
  onItemsLoaded: (items: ItineraryItem[]) => void
  onSaveStateChange?: (saveState: SaveState) => void
  onCancel: () => void
}

const TITLE_PLACEHOLDERS: Record<ItemKind, string> = {
  activity: "e.g. Old town walking tour",
  transport: "e.g. Flight to Istanbul",
  lodging: "e.g. Hotel check-in",
}

const LOCATION_PLACEHOLDERS: Record<ItemKind, string> = {
  activity: "Venue or address (optional)",
  transport: "Terminal, gate or station (optional)",
  lodging: "Hotel name or street address (optional)",
}

// Server functions have no time limit. After this long the form can be closed, although it does not
// know yet if the item was saved.
const SLOW_SAVE_MS = 10_000

const SAVE_FALLBACK_ERROR = "Could not save the item. Please try again."
const ITEM_DELETED_ERROR =
  "Another member has deleted this item, so it can no longer be changed."

// Says that an item was not saved when its form is no longer there to show it. The message stays until
// the member closes it, because it can come long after they left the form.
function showNotSaved(title: string) {
  toast.error(`"${title}" was not saved.`, {
    duration: Infinity,
    closeButton: true,
  })
}

// Renders the matching icon for each itinerary item category.
function KindIcon({ kind }: { kind: ItemKind }) {
  if (kind === "transport")
    return <PlaneIcon className="size-3.5" aria-hidden />
  if (kind === "lodging")
    return <BedDoubleIcon className="size-3.5" aria-hidden />
  return <CompassIcon className="size-3.5" aria-hidden />
}

export function ItineraryItemForm({
  ref,
  tripId,
  bounds,
  existingItems,
  mode,
  itemId,
  itemVersion = "",
  initialDraft,
  onSaved,
  onItemsLoaded,
  onSaveStateChange,
  onCancel,
}: Props) {
  const [draft, setDraft] = useState<ItemDraft>(initialDraft)
  // The saved item the member's changes are based on.
  const [opened, setOpened] = useState({
    draft: initialDraft,
    version: itemVersion,
  })
  // Set once another member's changes were added to the form: the fields both of them changed.
  const [mergedClashes, setMergedClashes] = useState<FieldClash[] | null>(null)
  // The overlapping items the member was warned about when they last pressed save (US-13).
  const [warnedItemIds, setWarnedItemIds] = useState<string[]>([])
  const [error, setError] = useState("")
  const [saveState, setSaveState] = useState<SaveState>("idle")
  // The draft as it is now. Code that continues after an await still has the `draft` from before it.
  const latestDraft = useRef(initialDraft)
  const runningSave = useRef<RunningSave | null>(null)

  const editedItemId = mode === "edit" ? itemId : undefined
  // True from the moment a live update removes the item from the trip.
  const isDeleted =
    editedItemId !== undefined &&
    !existingItems.some((item) => item.id === editedItemId)
  // Anything typed while saving would be lost when the form closes, and a deleted item cannot be
  // saved. The text fields become read-only instead of disabled, so they keep the keyboard focus and
  // their text can still be copied.
  const isLocked = saveState !== "idle" || isDeleted
  const shownError = isDeleted ? ITEM_DELETED_ERROR : error
  const isUnsaved = hasUnsavedChanges(opened.draft, draft)
  const overlappingItems = findOverlappingItems(
    { date: draft.date, startTime: draft.startTime, endTime: draft.endTime },
    existingItems,
    editedItemId
  )
  const hasConflict = overlappingItems.length > 0
  const conflictAcknowledged =
    hasConflict && areOverlapsConfirmed(overlappingItems, warnedItemIds)

  useEffect(() => {
    latestDraft.current = draft
  }, [draft])

  // A save that is still running when the form goes away must not wait for it any more.
  useEffect(
    () => () => {
      if (!runningSave.current) return
      clearTimeout(runningSave.current.slowTimer)
      runningSave.current.isFormGone = true
    },
    []
  )

  // Called when the member closes the form, opens another one in its place or deletes its item. If the
  // item was not sent yet, it is not sent any more, and the member hears that at once, because the
  // request before it may never end. If it was sent, its result is still shown when it arrives. An
  // item the member deleted needs no message.
  function abandonSave({ isItemDeleted } = { isItemDeleted: false }) {
    const save = runningSave.current
    if (!save || (save.isSent && !isItemDeleted)) return
    save.isAbandoned = true
    if (!isItemDeleted) showNotSaved(save.title)
  }

  useImperativeHandle(ref, () => ({
    itemId: editedItemId,
    hasUnsavedChanges: isUnsaved,
    abandonSave,
  }))

  // The page needs the save state too: it decides what happens when another form is asked for.
  function changeSaveState(next: SaveState) {
    setSaveState(next)
    onSaveStateChange?.(next)
  }

  // Normalizes a valid freeform time ("9:30" or "2:15 pm") to "HH:MM" when leaving the field.
  function formatTimeOnBlur(key: "startTime" | "endTime") {
    if (isLocked) return
    const normalized = normalizeTimeInput(draft[key])
    if (normalized && normalized !== draft[key]) {
      setDraft((current) => ({ ...current, [key]: normalized }))
    }
  }

  // Updates a single draft field and resets stale errors or conflict confirmation when schedule changes.
  function updateField<K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) {
    if (isLocked) return
    setDraft((current) => ({ ...current, [key]: value }))
    if (error) setError("")
    if (key === "date" || key === "startTime" || key === "endTime") {
      setWarnedItemIds([])
    }
  }

  // Adds what another member has saved since the form was opened, so the member can look at it before
  // saving their own changes on top (US-10, US-14).
  function addOthersChanges(current: ItineraryItem) {
    const theirs = draftFromItem(current)
    const merged = mergeDrafts(opened.draft, latestDraft.current, theirs)
    setDraft(merged.draft)
    setMergedClashes(merged.clashes)
    setOpened({ draft: theirs, version: current.updatedAt })
    setWarnedItemIds([])
  }

  // Compares the form with the trip's latest items, because another member may have changed the plan
  // since it was opened. False when the member has to look at something first, which the form shows.
  function isReadyToSave(
    input: ItemInput,
    latestItems: readonly ItineraryItem[]
  ): boolean {
    const current = latestItems.find((item) => item.id === editedItemId)
    if (editedItemId && !current) {
      // The form says that the item is deleted for as long as the page does not have it. If a live
      // update brings it back, what is still true is that this save did not happen.
      setError(SAVE_FALLBACK_ERROR)
      return false
    }
    if (current && current.updatedAt !== opened.version) {
      addOthersChanges(current)
      return false
    }

    const overlaps = findOverlappingItems(input, latestItems, editedItemId)
    if (areOverlapsConfirmed(overlaps, warnedItemIds)) return true

    setWarnedItemIds(overlaps.map((item) => item.id))
    return false
  }

  // Checks the input against the trip's latest items, then calls addItem or updateItem. Null when it
  // sent nothing, because the member has to look at something in the form first or has left it.
  async function saveItem(
    input: ItemInput,
    save: RunningSave
  ): Promise<Result<ItineraryItem> | null> {
    const latest = await listItems(tripId)
    if (save.isAbandoned) return null
    if (!latest.ok) return latest
    onItemsLoaded(latest.data)
    if (!isReadyToSave(input, latest.data)) return null

    save.isSent = true
    return editedItemId
      ? updateItem(editedItemId, input, opened.version)
      : addItem(tripId, input)
  }

  // Validates the draft locally, saves it, then shows the result: in the form, or on the page when the
  // form is gone by then.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const checked = validateItemDraft(draft, bounds)
    if (!checked.ok) {
      setError(checked.error)
      return
    }

    setError("")
    setMergedClashes(null)
    changeSaveState("saving")
    // Show the times as they are saved, because leaving a time field does nothing during a save.
    const { title, startTime, endTime } = checked.data
    setDraft((current) => ({ ...current, startTime, endTime }))

    const save: RunningSave = {
      title,
      slowTimer: setTimeout(() => changeSaveState("slow"), SLOW_SAVE_MS),
      isSent: false,
      isFormGone: false,
      isAbandoned: false,
    }
    runningSave.current = save
    const result = await saveItem(checked.data, save).catch(() =>
      failure(SAVE_FALLBACK_ERROR)
    )
    runningSave.current = null
    clearTimeout(save.slowTimer)

    // An abandoned save that still succeeded was for an item the member has deleted since: the server
    // saved the change before the delete, so showing it would bring the deleted item back.
    if (result?.ok && !save.isAbandoned) onSaved(result.data, mode)
    if (save.isFormGone) {
      if (!result?.ok && !save.isAbandoned) showNotSaved(title)
      return
    }
    changeSaveState("idle")
    if (result && !result.ok) setError(result.error)
  }

  return (
    <Card size="sm" className="border border-border">
      <CardHeader className="border-b">
        <CardTitle>
          <h2>
            {isDeleted
              ? "Deleted itinerary item"
              : mode === "edit"
                ? "Edit itinerary item"
                : "Add itinerary item"}
          </h2>
        </CardTitle>
        <CardDescription>
          {isDeleted
            ? "Copy anything you want to keep before you close this form."
            : `Choose a category, date (${bounds.startDate} to ${bounds.endDate}) and time slot.`}
        </CardDescription>
        <CardAction>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onCancel}
            disabled={saveState === "saving"}
            aria-label="Close form"
          >
            <XIcon className="size-4" />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {/* Category selector for transport, lodging or activity (US-09). */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold tracking-wide uppercase">
              Category
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {ITEM_KINDS.map((kind) => {
                const selected = draft.kind === kind
                return (
                  <Button
                    key={kind}
                    type="button"
                    size="sm"
                    variant={selected ? "default" : "outline"}
                    aria-pressed={selected}
                    disabled={isLocked}
                    onClick={() => updateField("kind", kind)}
                    className="w-full"
                  >
                    <KindIcon kind={kind} />
                    {ITEM_KIND_LABELS[kind]}
                  </Button>
                )
              })}
            </div>
          </fieldset>

          {/* Core item details: title, date and start/end time. */}
          <div className="space-y-2">
            <Label htmlFor="itinerary-title">Title</Label>
            <Input
              id="itinerary-title"
              readOnly={isLocked}
              type="text"
              value={draft.title}
              onChange={(event) => updateField("title", event.target.value)}
              placeholder={TITLE_PLACEHOLDERS[draft.kind]}
              maxLength={MAX_TITLE_LENGTH}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <TripDateField
              id="itinerary-date"
              label={draft.kind === "lodging" ? "Check-in date" : "Date"}
              value={draft.date}
              earliest={bounds.startDate}
              latest={bounds.endDate}
              disabled={isLocked}
              onChange={(date) => updateField("date", date)}
            />

            {/* Freeform start time input (supports HH:MM or 12-hour like "9:30" / "2:15 pm"). */}
            <div className="space-y-2">
              <Label htmlFor="itinerary-start-time">Start time</Label>
              <InputGroup>
                <InputGroupAddon>
                  <ClockIcon aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  id="itinerary-start-time"
                  readOnly={isLocked}
                  type="text"
                  inputMode="text"
                  value={draft.startTime}
                  onChange={(event) =>
                    updateField("startTime", event.target.value)
                  }
                  onBlur={() => formatTimeOnBlur("startTime")}
                  placeholder="09:00 or 9:00 am"
                  className="font-sans tabular-nums"
                  required
                />
              </InputGroup>
            </div>

            {/* Freeform end time input (supports HH:MM or 12-hour like "14:30" / "2:30 pm"). */}
            <div className="space-y-2">
              <Label htmlFor="itinerary-end-time">End time</Label>
              <InputGroup>
                <InputGroupAddon>
                  <ClockIcon aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  id="itinerary-end-time"
                  readOnly={isLocked}
                  type="text"
                  inputMode="text"
                  value={draft.endTime}
                  onChange={(event) =>
                    updateField("endTime", event.target.value)
                  }
                  onBlur={() => formatTimeOnBlur("endTime")}
                  placeholder="10:30 or 10:30 am"
                  className="font-sans tabular-nums"
                  required
                />
              </InputGroup>
            </div>
          </div>

          {/* Lodging also needs the day the group leaves (US-09). */}
          {draft.kind === "lodging" && (
            <div className="grid gap-4 border border-border bg-muted/30 p-4 sm:grid-cols-3">
              <TripDateField
                id="itinerary-check-out-date"
                label="Check-out date"
                value={draft.checkOutDate}
                earliest={draft.date}
                latest={bounds.endDate}
                disabled={isLocked}
                onChange={(date) => updateField("checkOutDate", date)}
              />
            </div>
          )}

          {/* Transport-specific route fields required when kind is transport. */}
          {draft.kind === "transport" && (
            <div className="grid gap-4 border border-border bg-muted/30 p-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="itinerary-transport-mode">Transport mode</Label>
                <Select
                  value={draft.transportMode}
                  disabled={isLocked}
                  onValueChange={(value) =>
                    updateField("transportMode", value as TransportMode)
                  }
                >
                  <SelectTrigger
                    id="itinerary-transport-mode"
                    className="w-full"
                  >
                    <SelectValue placeholder="Choose transport" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {TRANSPORT_MODES.map((option) => (
                      <SelectItem key={option} value={option}>
                        {TRANSPORT_MODE_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="itinerary-from">From</Label>
                <Input
                  id="itinerary-from"
                  readOnly={isLocked}
                  type="text"
                  value={draft.from}
                  onChange={(event) => updateField("from", event.target.value)}
                  placeholder="Departure city or station"
                  maxLength={MAX_TEXT_LENGTH}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="itinerary-to">To</Label>
                <Input
                  id="itinerary-to"
                  readOnly={isLocked}
                  type="text"
                  value={draft.to}
                  onChange={(event) => updateField("to", event.target.value)}
                  placeholder="Arrival city or station"
                  maxLength={MAX_TEXT_LENGTH}
                  required
                />
              </div>
            </div>
          )}

          {/* Optional location, web link and note (US-14). The link and the note have no maxLength,
              because the browser would cut a long paste without telling the member. Saving refuses
              long text instead. */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="itinerary-location">Location</Label>
              <Input
                id="itinerary-location"
                readOnly={isLocked}
                type="text"
                value={draft.location}
                onChange={(event) =>
                  updateField("location", event.target.value)
                }
                placeholder={LOCATION_PLACEHOLDERS[draft.kind]}
                maxLength={MAX_TEXT_LENGTH}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="itinerary-url">Web link</Label>
              <Input
                id="itinerary-url"
                readOnly={isLocked}
                type="url"
                value={draft.url}
                onChange={(event) => updateField("url", event.target.value)}
                placeholder="https://example.com/booking"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="itinerary-note">Note</Label>
            <Textarea
              id="itinerary-note"
              readOnly={isLocked}
              rows={3}
              value={draft.note}
              onChange={(event) => updateField("note", event.target.value)}
              placeholder="Booking reference or reminders (optional)"
            />
          </div>

          {mergedClashes && !isDeleted && (
            <Alert>
              <UsersIcon />
              <AlertTitle>Another member changed this item</AlertTitle>
              <AlertDescription>
                <p>
                  Their changes are now in the form too. Check the item, then
                  save again.
                </p>
                {mergedClashes.length > 0 && (
                  <>
                    <p>
                      You both changed these, and the form has your version:
                    </p>
                    <ul className="list-disc ps-5">
                      {mergedClashes.map(({ label, theirs }) => (
                        <li key={label} className="break-words">
                          {label}:{" "}
                          {theirs
                            ? `they wrote “${theirs}”`
                            : "they removed it"}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </AlertDescription>
            </Alert>
          )}

          {hasConflict && !isDeleted && (
            <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-900 after:bg-amber-500 dark:text-amber-200">
              <AlertTriangleIcon />
              <AlertTitle>Scheduling conflict</AlertTitle>
              <AlertDescription className="text-amber-900/90 dark:text-amber-200/90">
                Overlaps with {formatOverlapSummary(overlappingItems)}.
                {conflictAcknowledged
                  ? " Adjust the time above or click Save anyway to keep both."
                  : " Adjust the time or confirm to save anyway."}
              </AlertDescription>
            </Alert>
          )}

          {saveState === "slow" && !isDeleted && (
            <Alert>
              <HourglassIcon />
              <AlertTitle>Saving is taking longer than usual</AlertTitle>
              <AlertDescription>
                You can keep waiting, or copy what you want to keep and close
                this form. If you close it, the item may or may not be saved.
              </AlertDescription>
            </Alert>
          )}

          {shownError && (
            <Alert variant="destructive">
              <AlertDescription>{shownError}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={saveState === "saving"}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isLocked}>
              {saveState !== "idle"
                ? "Saving..."
                : conflictAcknowledged
                  ? "Save anyway"
                  : mode === "edit"
                    ? "Save changes"
                    : "Add item"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
