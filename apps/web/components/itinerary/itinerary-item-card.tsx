"use client"

// Displays one itinerary item with edit (US-10), confirmed delete (US-11), notes and links (US-14).

import { useState } from "react"
import {
  ArrowRightIcon,
  BedDoubleIcon,
  ClockIcon,
  CompassIcon,
  ExternalLinkIcon,
  MapPinIcon,
  PencilIcon,
  PlaneIcon,
  StickyNoteIcon,
  Trash2Icon,
  UserIcon,
} from "lucide-react"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"

import { deleteItem, type ItemKind, type ItineraryItem } from "@/lib/itinerary"
import {
  ITEM_KIND_LABELS,
  TRANSPORT_MODE_LABELS,
  formatTimeRange,
  isSafeHttpUrl,
} from "@/lib/itinerary-view"

type Props = {
  item: ItineraryItem
  isEditing: boolean
  onEdit: (item: ItineraryItem) => void
  onDeleted: (item: ItineraryItem) => void
}

const KIND_BADGE_STYLES: Record<ItemKind, string> = {
  transport: "border-primary/30 bg-primary/10 text-primary",
  lodging:
    "border-amber-600/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  activity:
    "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
}

const DELETE_FALLBACK_ERROR = "Could not delete the item. Please try again."

// Renders the category icon next to the badge label.
function KindIcon({ kind }: { kind: ItemKind }) {
  if (kind === "transport") return <PlaneIcon className="size-3" aria-hidden />
  if (kind === "lodging")
    return <BedDoubleIcon className="size-3" aria-hidden />
  return <CompassIcon className="size-3" aria-hidden />
}

export function ItineraryItemCard({
  item,
  isEditing,
  onEdit,
  onDeleted,
}: Props) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState("")

  // Confirms and deletes the item through the server action (US-11).
  async function handleConfirmDelete() {
    setDeleteError("")
    setIsDeleting(true)

    try {
      const result = await deleteItem(item.id)
      if (!result.ok) {
        setDeleteError(result.error)
        return
      }
      onDeleted(item)
    } catch {
      setDeleteError(DELETE_FALLBACK_ERROR)
    } finally {
      setIsDeleting(false)
    }
  }

  const hasSafeUrl = Boolean(item.url && isSafeHttpUrl(item.url))
  const modeLabel = item.transportMode
    ? TRANSPORT_MODE_LABELS[item.transportMode]
    : null

  return (
    <article
      className={
        isEditing
          ? "border border-primary bg-primary/5 p-4 transition-colors"
          : "border border-border bg-card p-4 transition-colors"
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          {/* Time slot and category badge row. */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-foreground tabular-nums">
              <ClockIcon
                className="size-3.5 text-muted-foreground"
                aria-hidden
              />
              {formatTimeRange(item.startTime, item.endTime)}
            </span>

            <span
              className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-semibold tracking-wider uppercase ${KIND_BADGE_STYLES[item.kind]}`}
            >
              <KindIcon kind={item.kind} />
              {ITEM_KIND_LABELS[item.kind]}
            </span>
          </div>

          {/* Item title. */}
          <h3 className="text-base font-semibold break-words text-foreground">
            {item.title}
          </h3>

          {/* Transport route details when the item is a transport leg. */}
          {item.kind === "transport" && item.from && item.to && (
            <p className="flex flex-wrap items-center gap-1.5 text-sm text-foreground">
              {modeLabel && (
                <span className="font-medium text-muted-foreground">
                  {modeLabel}:
                </span>
              )}
              <span className="break-words">{item.from}</span>
              <ArrowRightIcon
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden
              />
              <span className="break-words">{item.to}</span>
            </p>
          )}

          {/* Optional location, note and web link (US-14). */}
          {item.location && (
            <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <MapPinIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span className="break-words">{item.location}</span>
            </p>
          )}

          {item.note && (
            <p className="flex items-start gap-1.5 text-sm whitespace-pre-wrap text-muted-foreground">
              <StickyNoteIcon
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden
              />
              <span className="break-words">{item.note}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs text-muted-foreground">
            {hasSafeUrl && item.url && (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4 hover:text-primary/80"
              >
                <ExternalLinkIcon className="size-3" aria-hidden />
                Open link
              </a>
            )}

            {item.addedBy && (
              <span className="inline-flex items-center gap-1">
                <UserIcon className="size-3" aria-hidden />
                Added by {item.addedBy.name}
              </span>
            )}
          </div>
        </div>

        {/* Action controls: edit or two-step confirmed delete. */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {confirmingDelete ? (
            <div className="flex flex-wrap items-center gap-2 border border-destructive/30 bg-destructive/5 px-3 py-1.5">
              <span className="text-xs font-medium text-destructive">
                Delete item?
              </span>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={isDeleting}
                onClick={() => {
                  setConfirmingDelete(false)
                  setDeleteError("")
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="xs"
                variant="destructive"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
              >
                {isDeleting ? "Deleting..." : "Confirm"}
              </Button>
            </div>
          ) : (
            <>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => onEdit(item)}
              >
                <PencilIcon className="size-3" aria-hidden />
                Edit
              </Button>
              <Button
                type="button"
                size="xs"
                variant="destructive"
                onClick={() => setConfirmingDelete(true)}
              >
                <Trash2Icon className="size-3" aria-hidden />
                Delete
              </Button>
            </>
          )}
        </div>
      </div>

      {deleteError && (
        <Alert variant="destructive" className="mt-3">
          <AlertDescription>{deleteError}</AlertDescription>
        </Alert>
      )}
    </article>
  )
}
