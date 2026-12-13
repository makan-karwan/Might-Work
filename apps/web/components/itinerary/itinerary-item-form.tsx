"use client"

// Form for adding (US-09) and editing (US-10) itinerary items, including notes and links (US-14).

import { useState, type FormEvent } from "react"
import { BedDoubleIcon, CompassIcon, PlaneIcon, XIcon } from "lucide-react"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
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
import { Label } from "@workspace/ui/components/label"
import { cn } from "@workspace/ui/lib/utils"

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
  validateItemDraft,
  type ItemDraft,
  type TripDateBounds,
} from "@/lib/itinerary-view"

type Props = {
  tripId: string
  bounds: TripDateBounds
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
  if (kind === "transport")
    return <PlaneIcon className="size-3.5" aria-hidden />
  if (kind === "lodging")
    return <BedDoubleIcon className="size-3.5" aria-hidden />
  return <CompassIcon className="size-3.5" aria-hidden />
}

export function ItineraryItemForm({
  tripId,
  bounds,
  mode,
  itemId,
  initialDraft,
  onSaved,
  onCancel,
}: Props) {
  const [draft, setDraft] = useState<ItemDraft>(initialDraft)
  const [error, setError] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Updates a single draft field and clears any stale validation error.
  function updateField<K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    if (error) setError("")
  }

  // Validates the draft locally, then calls addItem or updateItem on the server.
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
            <div className="space-y-2">
              <Label htmlFor="itinerary-date">Date</Label>
              <Input
                id="itinerary-date"
                type="date"
                value={draft.date}
                min={bounds.startDate}
                max={bounds.endDate}
                onChange={(event) => updateField("date", event.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="itinerary-start-time">Start time</Label>
              <Input
                id="itinerary-start-time"
                type="time"
                value={draft.startTime}
                onChange={(event) =>
                  updateField("startTime", event.target.value)
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="itinerary-end-time">End time</Label>
              <Input
                id="itinerary-end-time"
                type="time"
                value={draft.endTime}
                onChange={(event) => updateField("endTime", event.target.value)}
                required
              />
            </div>
          </div>

          {/* Transport-specific route fields required when kind is transport. */}
          {draft.kind === "transport" && (
            <div className="grid gap-4 border border-border bg-muted/30 p-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="itinerary-transport-mode">Transport mode</Label>
                <select
                  id="itinerary-transport-mode"
                  value={draft.transportMode}
                  onChange={(event) =>
                    updateField(
                      "transportMode",
                      event.target.value as TransportMode
                    )
                  }
                  className={cn(
                    "h-10 w-full min-w-0 border border-transparent border-b-input bg-transparent px-0 py-1 text-base transition-[color,border-color] outline-none focus-visible:border-b-ring md:text-sm"
                  )}
                >
                  {TRANSPORT_MODES.map((option) => (
                    <option key={option} value={option} className="bg-card">
                      {TRANSPORT_MODE_LABELS[option]}
                    </option>
                  ))}
                </select>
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
            <textarea
              id="itinerary-note"
              rows={3}
              value={draft.note}
              onChange={(event) => updateField("note", event.target.value)}
              placeholder="Booking reference, check-out details, or reminders (optional)"
              className="w-full min-w-0 resize-y border border-border bg-transparent px-3 py-2 text-base transition-[color,border-color] outline-none placeholder:text-muted-foreground focus-visible:border-ring md:text-sm"
            />
          </div>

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
