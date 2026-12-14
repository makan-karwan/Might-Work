"use client"

// Form for adding (US-09) and editing (US-10) itinerary items, including notes and links (US-14).

import { useState, type FormEvent } from "react"
import {
  AlertTriangleIcon,
  BedDoubleIcon,
  CalendarIcon,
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
import { Calendar } from "@workspace/ui/components/calendar"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Textarea } from "@workspace/ui/components/textarea"
import { cn } from "@workspace/ui/lib/utils"

import { PICKER_TRIGGER } from "@/components/trips/picker-trigger"
import { formatLongDate, isoToLocalDate, localDateToIso } from "@/lib/dates"
import {
  addItem,
  updateItem,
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
  listTimeOptions,
  validateItemDraft,
  type ItemDraft,
  type TripDateBounds,
} from "@/lib/itinerary-view"

type Props = {
  tripId: string
  bounds: TripDateBounds
  existingItems: readonly ItineraryItem[]
  mode: "add" | "edit"
  itemId?: string
  initialDraft: ItemDraft
  onSaved: (item: ItineraryItem, mode: "add" | "edit") => void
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
  onCancel,
}: Props) {
  const [draft, setDraft] = useState<ItemDraft>(initialDraft)
  const [dateOpen, setDateOpen] = useState(false)
  const [conflictAcknowledged, setConflictAcknowledged] = useState(false)
  const [error, setError] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const selectedDate = isoToLocalDate(draft.date)
  const startBound = isoToLocalDate(bounds.startDate)
  const endBound = isoToLocalDate(bounds.endDate)
  const timeOptions = listTimeOptions([draft.startTime, draft.endTime])
  const overlappingItems = findOverlappingItems(
    { date: draft.date, startTime: draft.startTime, endTime: draft.endTime },
    existingItems,
    mode === "edit" ? itemId : undefined
  )
  const hasConflict = overlappingItems.length > 0

  // Updates a single draft field and resets stale errors or conflict confirmation when schedule changes.
  function updateField<K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    if (error) setError("")
    if (key === "date" || key === "startTime" || key === "endTime") {
      setConflictAcknowledged(false)
    }
  }

  // Validates the draft locally, warns on overlaps before saving, then calls addItem or updateItem.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const checked = validateItemDraft(draft, bounds)
    if (!checked.ok) {
      setError(checked.error)
      return
    }

    if (hasConflict && !conflictAcknowledged) {
      setConflictAcknowledged(true)
      return
    }

    setError("")
    setIsSubmitting(true)

    try {
      const result =
        mode === "edit" && itemId
          ? await updateItem(itemId, checked.data)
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
            {/* Radix Popover + Calendar date picker constrained to the trip's dates. */}
            <div className="space-y-2">
              <Label htmlFor="itinerary-date">Date</Label>
              <Popover open={dateOpen} onOpenChange={setDateOpen}>
                <PopoverTrigger asChild>
                  <Button
                    id="itinerary-date"
                    type="button"
                    variant="outline"
                    data-empty={!selectedDate}
                    className={cn(PICKER_TRIGGER, "justify-start")}
                  >
                    <CalendarIcon aria-hidden />
                    <span>
                      {selectedDate
                        ? formatLongDate(draft.date)
                        : "Pick a date"}
                    </span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-auto p-0">
                  <Calendar
                    mode="single"
                    required
                    selected={selectedDate}
                    defaultMonth={selectedDate ?? startBound}
                    startMonth={startBound}
                    endMonth={endBound}
                    disabled={
                      startBound && endBound
                        ? { before: startBound, after: endBound }
                        : undefined
                    }
                    onSelect={(day) => {
                      updateField("date", localDateToIso(day))
                      setDateOpen(false)
                    }}
                    autoFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            {/* Radix Select dropdown for start time. */}
            <div className="space-y-2">
              <Label htmlFor="itinerary-start-time">Start time</Label>
              <Select
                value={draft.startTime}
                onValueChange={(value) => updateField("startTime", value)}
              >
                <SelectTrigger id="itinerary-start-time" className="w-full">
                  <span className="inline-flex items-center gap-2 tabular-nums">
                    <ClockIcon
                      className="size-3.5 text-muted-foreground"
                      aria-hidden
                    />
                    <SelectValue placeholder="Start time" />
                  </span>
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-64">
                  {timeOptions.map((time) => (
                    <SelectItem
                      key={time}
                      value={time}
                      className="tabular-nums"
                    >
                      {time}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Radix Select dropdown for end time. */}
            <div className="space-y-2">
              <Label htmlFor="itinerary-end-time">End time</Label>
              <Select
                value={draft.endTime}
                onValueChange={(value) => updateField("endTime", value)}
              >
                <SelectTrigger id="itinerary-end-time" className="w-full">
                  <span className="inline-flex items-center gap-2 tabular-nums">
                    <ClockIcon
                      className="size-3.5 text-muted-foreground"
                      aria-hidden
                    />
                    <SelectValue placeholder="End time" />
                  </span>
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-64">
                  {timeOptions.map((time) => (
                    <SelectItem
                      key={time}
                      value={time}
                      className="tabular-nums"
                    >
                      {time}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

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
              placeholder="Booking reference, check-out details, or reminders (optional)"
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
                : hasConflict && conflictAcknowledged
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
