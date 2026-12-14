"use client"

// Displays one itinerary item with edit (US-10), confirmed delete (US-11), notes and links (US-14).

import { useState, type MouseEvent } from "react"
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BedDoubleIcon,
  CircleAlertIcon,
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"

import { deleteItem, type ItemKind, type ItineraryItem } from "@/lib/itinerary"
import {
  ITEM_KIND_LABELS,
  TRANSPORT_MODE_LABELS,
  formatOverlapSummary,
  formatTimeRange,
  isSafeHttpUrl,
} from "@/lib/itinerary-view"

type Props = {
  item: ItineraryItem
  overlappingItems?: readonly ItineraryItem[]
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
  if (kind === "lodging") return <BedDoubleIcon className="size-3" aria-hidden />
  return <CompassIcon className="size-3" aria-hidden />
}

export function ItineraryItemCard({
  item,
  overlappingItems = [],
  isEditing,
  onEdit,
  onDeleted,
}: Props) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState("")

  // Confirms and deletes the item through the server action (US-11).
  async function handleConfirmDelete(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    setDeleteError("")
    setIsDeleting(true)

    try {
      const result = await deleteItem(item.id)
      if (!result.ok) {
        setDeleteError(result.error)
        return
      }
      setConfirmOpen(false)
      onDeleted(item)
    } catch {
      setDeleteError(DELETE_FALLBACK_ERROR)
    } finally {
      setIsDeleting(false)
    }
  }

  const hasSafeUrl = Boolean(item.url && isSafeHttpUrl(item.url))
  const hasConflict = overlappingItems.length > 0
  const modeLabel = item.transportMode
    ? TRANSPORT_MODE_LABELS[item.transportMode]
    : null
  const cardBorder = isEditing
    ? "border-primary bg-primary/5"
    : hasConflict
      ? "border-amber-500/60 bg-amber-500/[0.03]"
      : "border-border bg-card"

  return (
    <article className={`border p-4 transition-colors ${cardBorder}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          {/* Time slot, category badge and conflict badge row. */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-foreground tabular-nums">
              <ClockIcon
                className="size-3.5 text-muted-foreground"
                aria-hidden
              />
              {formatTimeRange(item.startTime, item.endTime)}
            </span>

            <Badge variant="outline" className={KIND_BADGE_STYLES[item.kind]}>
              <KindIcon kind={item.kind} />
              {ITEM_KIND_LABELS[item.kind]}
            </Badge>

            {hasConflict && (
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
              >
                <AlertTriangleIcon className="size-3" aria-hidden />
                Overlap
              </Badge>
            )}
          </div>

          {/* Item title. */}
          <h3 className="text-base font-semibold break-words text-foreground">
            {item.title}
          </h3>

          {/* Scheduling conflict callout naming every overlapping item (US-13). */}
          {hasConflict && (
            <p className="flex items-start gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
              <AlertTriangleIcon
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden
              />
              <span className="break-words">
                Overlaps with {formatOverlapSummary(overlappingItems)}
              </span>
            </p>
          )}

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

        {/* Action controls: edit and Radix AlertDialog delete confirmation. */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => onEdit(item)}
          >
            <PencilIcon className="size-3" aria-hidden />
            Edit
          </Button>

          <AlertDialog
            open={confirmOpen}
            onOpenChange={(nextOpen) => {
              if (isDeleting) return
              setConfirmOpen(nextOpen)
              if (!nextOpen) setDeleteError("")
            }}
          >
            <AlertDialogTrigger asChild>
              <Button type="button" size="xs" variant="destructive">
                <Trash2Icon className="size-3" aria-hidden />
                Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this item?</AlertDialogTitle>
                <AlertDialogDescription>
                  &ldquo;{item.title}&rdquo; will be removed from the shared
                  itinerary for every member.
                </AlertDialogDescription>
              </AlertDialogHeader>

              {deleteError && (
                <Alert variant="destructive">
                  <CircleAlertIcon />
                  <AlertDescription>{deleteError}</AlertDescription>
                </Alert>
              )}

              <AlertDialogFooter>
                <AlertDialogCancel disabled={isDeleting}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                >
                  {isDeleting ? "Deleting…" : "Delete item"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </article>
  )
}
