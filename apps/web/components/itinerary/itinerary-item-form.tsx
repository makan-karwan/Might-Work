"use client"

// Form for adding (US-09) and editing (US-10) itinerary items, including notes and links (US-14).

import { useState, type FormEvent } from "react"
import {
  AlertTriangleIcon,
  BedDoubleIcon,
  ClockIcon,
  CompassIcon,
  PlaneIcon,
  XIcon,
} from "lucide-react"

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
  ITEM_KIND_LABELS,
  ITEM_KINDS,
  MAX_TEXT_LENGTH,
  MAX_TITLE_LENGTH,
  TRANSPORT_MODE_LABELS,
  TRANSPORT_MODES,
  findOverlappingItems,
  formatOverlapSummary,
  normalizeTimeInput,
  validateItemDraft,
  type ItemDraft,
  type TripDateBounds,
} from "@/lib/itinerary-view"
import { success, type Result } from "@/lib/result"

type Props = {
  tripId: string
  bounds: TripDateBounds
  existingItems: readonly ItineraryItem[]
  mode: "add" | "edit"
  itemId?: string
  initialDraft: ItemDraft
  onSaved: (item: ItineraryItem, mode: "add" | "edit") => void
  // The trip's latest items, loaded again before saving, so the page can show them.
  onItemsLoaded: (items: ItineraryItem[]) => void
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

const SAVE_FALLBACK_ERROR = "Could not save the item. Please try again."

// Renders the matching icon for each itinerary item category.
function KindIcon({ kind }: { kind: ItemKind }) {
  if (kind === "transport") return <PlaneIcon className="size-3.5" aria-hidden />
  if (kind === "lodging") return <BedDoubleIcon className="size-3.5" aria-hidden />
  return <CompassIcon className="size-3.5" aria-hidden />
}

export function ItineraryItemForm({
  tripId,
  bounds,
  existingItems,
  mode,
  itemId,
  initialDraft,
  onSaved,
  onItemsLoaded,
  onCancel,
}: Props) {
  const [draft, setDraft] = useState<ItemDraft>(initialDraft)
  // The overlapping items the member was warned about when they last pressed save (US-13).
  const [warnedItemIds, setWarnedItemIds] = useState<string[]>([])
  const [error, setError] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const editedItemId = mode === "edit" ? itemId : undefined
  const overlappingItems = findOverlappingItems(
    { date: draft.date, startTime: draft.startTime, endTime: draft.endTime },
    existingItems,
    editedItemId
  )
  const hasConflict = overlappingItems.length > 0
  const conflictAcknowledged = hasConflict && wasWarnedAbout(overlappingItems)

  // True when the member has already been warned about every one of these items.
  function wasWarnedAbout(items: readonly ItineraryItem[]): boolean {
    return items.every((item) => warnedItemIds.includes(item.id))
  }

  // Normalizes a valid freeform time ("9:30" or "2:15 pm") to "HH:MM" when leaving the field.
  function formatTimeOnBlur(key: "startTime" | "endTime") {
    const normalized = normalizeTimeInput(draft[key])
    if (normalized && normalized !== draft[key]) {
      setDraft((current) => ({ ...current, [key]: normalized }))
    }
  }

  // Updates a single draft field and resets stale errors or conflict confirmation when schedule changes.
  function updateField<K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    if (error) setError("")
    if (key === "date" || key === "startTime" || key === "endTime") {
      setWarnedItemIds([])
    }
  }

  // Looks for overlaps among the trip's latest items, because another member may have changed the
  // plan since this page was opened (US-13). Gives back whether the item can be saved: no overlaps,
  // or only ones the member has already been warned about.
  async function checkOverlaps(input: ItemInput): Promise<Result<boolean>> {
    const latest = await listItems(tripId)
    if (!latest.ok) return latest

    onItemsLoaded(latest.data)
    const clashes = findOverlappingItems(input, latest.data, editedItemId)
    if (wasWarnedAbout(clashes)) return success(true)

    setWarnedItemIds(clashes.map((item) => item.id))
    return success(false)
  }

  // Validates the draft locally, warns on overlaps before saving, then calls addItem or updateItem.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const checked = validateItemDraft(draft, bounds)
    if (!checked.ok) {
      setError(checked.error)
      return
    }

    setError("")
    setIsSubmitting(true)

    try {
      const canSave = await checkOverlaps(checked.data)
      if (!canSave.ok) {
        setError(canSave.error)
        return
      }
      if (!canSave.data) return

      const result = editedItemId
        ? await updateItem(editedItemId, checked.data)
        : await addItem(tripId, checked.data)

      if (!result.ok) {
        setError(result.error)
        return
      }

      onSaved(result.data, mode)
    } catch {
      setError(SAVE_FALLBACK_ERROR)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Card size="sm" className="border border-border">
      <CardHeader className="border-b">
        <CardTitle>
          <h2>
            {mode === "edit" ? "Edit itinerary item" : "Add itinerary item"}
          </h2>
        </CardTitle>
        <CardDescription>
          Choose a category, date ({bounds.startDate} to {bounds.endDate}) and
          time slot.
        </CardDescription>
        <CardAction>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onCancel}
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

          {/* Optional location, web link and note (US-14). */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="itinerary-location">Location</Label>
              <Input
                id="itinerary-location"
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
              rows={3}
              value={draft.note}
              onChange={(event) => updateField("note", event.target.value)}
              placeholder="Booking reference or reminders (optional)"
            />
          </div>

          {hasConflict && (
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

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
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
