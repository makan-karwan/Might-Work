"use client"

// Creative travel-artifact cards for itinerary items:
// - Transport renders as a perforated boarding pass / transit ticket with a live route header.
// - Lodging renders as a warm brass-accented hotel keycard / folio voucher.
// - Activity renders as a numbered Swiss editorial city dispatch card.

import { useState, type MouseEvent } from "react"
import {
  AlertTriangleIcon,
  ArrowUpRightIcon,
  BedDoubleIcon,
  BusIcon,
  CarIcon,
  CarTaxiFrontIcon,
  CircleAlertIcon,
  ClockIcon,
  CompassIcon,
  FootprintsIcon,
  KeyRoundIcon,
  MapPinIcon,
  PencilIcon,
  PlaneIcon,
  ShipIcon,
  StickyNoteIcon,
  TrainFrontIcon,
  Trash2Icon,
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
import { cn } from "@workspace/ui/lib/utils"

import { DESTINATION_FONT } from "@/components/destination-cover"
import { MemberAvatar } from "@/components/member-avatar"
import {
  deleteItem,
  type ItineraryItem,
  type TransportMode,
} from "@/lib/itinerary"
import {
  TRANSPORT_MODE_LABELS,
  formatDayHeading,
  formatDayNumber,
  formatDuration,
  formatOverlapSummary,
  formatTimeRange,
} from "@/lib/itinerary-view"
import { isWebLink } from "@/lib/web-link"

type Props = {
  item: ItineraryItem
  stopIndex?: number
  overlappingItems?: readonly ItineraryItem[]
  isEditing: boolean
  onEdit: (item: ItineraryItem) => void
  onDeleted: (item: ItineraryItem) => void
}

const DELETE_FALLBACK_ERROR = "Could not delete the item. Please try again."

// Decorative bar widths for the boarding pass stub barcode motif.
const BARCODE_WEIGHTS = [
  "w-0.5",
  "w-1",
  "w-0.5",
  "w-px",
  "w-1",
  "w-0.5",
  "w-px",
  "w-1.5",
  "w-0.5",
  "w-1",
  "w-px",
  "w-0.5",
  "w-1",
  "w-px",
  "w-0.5",
  "w-1",
] as const

// Returns the vehicle icon matching a transport item's mode.
function TransportModeIcon({
  mode,
  className = "size-4",
}: {
  mode: TransportMode | null
  className?: string
}) {
  switch (mode) {
    case "train":
      return <TrainFrontIcon className={className} aria-hidden />
    case "bus":
      return <BusIcon className={className} aria-hidden />
    case "car":
      return <CarIcon className={className} aria-hidden />
    case "taxi":
      return <CarTaxiFrontIcon className={className} aria-hidden />
    case "ferry":
      return <ShipIcon className={className} aria-hidden />
    case "walk":
      return <FootprintsIcon className={className} aria-hidden />
    default:
      return <PlaneIcon className={className} aria-hidden />
  }
}

// Top hazard ribbon shown across any artifact card that clashes with another item (US-13).
function ConflictRibbon({
  overlappingItems,
}: {
  overlappingItems: readonly ItineraryItem[]
}) {
  if (overlappingItems.length === 0) return null

  return (
    <div className="flex items-start gap-2 border-b border-amber-500/35 bg-amber-500/12 px-4 py-2 text-xs font-medium text-amber-900 dark:text-amber-200">
      <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <p className="min-w-0 break-words">
        <span className="font-sans tracking-wider uppercase">Overlap:</span>{" "}
        Clashes with {formatOverlapSummary(overlappingItems)}
      </p>
    </div>
  )
}

// Shared footer metadata: external link, creator avatar and edit/delete controls.
function CardFooterBar({
  item,
  onEdit,
  onDeleteTrigger,
  confirmOpen,
  setConfirmOpen,
  isDeleting,
  deleteError,
  setDeleteError,
  onConfirmDelete,
}: {
  item: ItineraryItem
  onEdit: (item: ItineraryItem) => void
  onDeleteTrigger?: () => void
  confirmOpen: boolean
  setConfirmOpen: (open: boolean) => void
  isDeleting: boolean
  deleteError: string
  setDeleteError: (value: string) => void
  onConfirmDelete: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  const hasSafeUrl = Boolean(item.url && isWebLink(item.url))

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        {item.addedBy && (
          <span className="inline-flex items-center gap-1.5">
            <MemberAvatar
              id={item.addedBy.id}
              name={item.addedBy.name}
              className="size-5 text-[10px]"
            />
            <span>{item.addedBy.name}</span>
          </span>
        )}

        {hasSafeUrl && item.url && (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 border border-border bg-muted/50 px-2 py-0.5 font-sans text-[11px] font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
          >
            Booking / link
            <ArrowUpRightIcon className="size-3" aria-hidden />
          </a>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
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
            <Button
              type="button"
              size="xs"
              variant="destructive"
              onClick={onDeleteTrigger}
            >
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
                onClick={onConfirmDelete}
              >
                {isDeleting ? "Deleting…" : "Delete item"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
}

export function ItineraryItemCard({
  item,
  stopIndex = 1,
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

  const hasConflict = overlappingItems.length > 0
  const duration = formatDuration(item.startTime, item.endTime)
  const stopTag = formatDayNumber(stopIndex)

  const frameClass = cn(
    "group/artifact relative overflow-hidden border bg-card transition-all duration-150 hover:shadow-md",
    isEditing
      ? "border-primary ring-2 ring-primary/20"
      : hasConflict
        ? "border-amber-500/70"
        : "border-border hover:border-foreground/25"
  )

  const footerProps = {
    item,
    onEdit,
    confirmOpen,
    setConfirmOpen,
    isDeleting,
    deleteError,
    setDeleteError,
    onConfirmDelete: handleConfirmDelete,
  }

  // 1) TRANSPORT: Boarding pass / transit ticket with perforated stub and barcode strip.
  if (item.kind === "transport") {
    const modeLabel = item.transportMode
      ? TRANSPORT_MODE_LABELS[item.transportMode]
      : "Transport"

    return (
      <article className={frameClass}>
        <ConflictRibbon overlappingItems={overlappingItems} />

        {/* Subtle top transit accent line. */}
        <div className="h-1 bg-primary" aria-hidden />

        <div className="grid sm:grid-cols-[minmax(0,1fr)_12rem]">
          {/* Main boarding pass body. */}
          <div className="flex min-w-0 flex-col justify-between gap-4 p-4 sm:p-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-sans text-[11px] font-semibold tracking-[0.18em] text-primary uppercase">
                  <TransportModeIcon
                    mode={item.transportMode}
                    className="size-3.5"
                  />
                  Transit pass · {modeLabel}
                </span>
                <span className="font-sans text-[11px] text-muted-foreground tabular-nums">
                  LEG #{stopTag}
                </span>
              </div>

              {/* Departures-board route display: FROM ----✈---- TO. */}
              {item.from && item.to && (
                <div className="flex flex-wrap items-center gap-3 py-1">
                  <span
                    className={cn(
                      DESTINATION_FONT,
                      "text-2xl leading-none tracking-tight break-words text-foreground uppercase sm:text-3xl"
                    )}
                  >
                    {item.from}
                  </span>

                  <div
                    className="flex min-w-16 flex-1 items-center gap-1.5 text-primary"
                    aria-hidden
                  >
                    <span className="h-px flex-1 border-t border-dashed border-primary/50" />
                    <TransportModeIcon
                      mode={item.transportMode}
                      className="size-4 shrink-0 transition-transform duration-200 group-hover/artifact:translate-x-1"
                    />
                    <span className="h-px flex-1 border-t border-dashed border-primary/50" />
                  </div>

                  <span
                    className={cn(
                      DESTINATION_FONT,
                      "text-2xl leading-none tracking-tight break-words text-foreground uppercase sm:text-3xl"
                    )}
                  >
                    {item.to}
                  </span>
                </div>
              )}

              <h3 className="text-sm font-semibold break-words text-foreground">
                {item.title}
              </h3>

              {item.location && (
                <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <MapPinIcon
                    className="mt-0.5 size-3.5 shrink-0"
                    aria-hidden
                  />
                  <span className="break-words">{item.location}</span>
                </p>
              )}

              {item.note && (
                <p className="border-s-2 border-primary/40 bg-muted/40 px-3 py-2 font-sans text-xs break-words whitespace-pre-wrap text-muted-foreground">
                  {item.note}
                </p>
              )}
            </div>

            <CardFooterBar {...footerProps} />
          </div>

          {/* Perforated ticket stub (right on desktop, bottom on mobile). */}
          <div className="relative flex flex-col justify-between gap-4 border-t border-dashed border-border bg-muted/35 p-4 sm:border-s sm:border-t-0 sm:p-5">
            {/* Circular ticket punch notches on the tear line (desktop). */}
            <span
              aria-hidden
              className="pointer-events-none hidden size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-border bg-background sm:absolute sm:top-0 sm:left-0 sm:block"
            />
            <span
              aria-hidden
              className="pointer-events-none hidden size-4 -translate-x-1/2 translate-y-1/2 rounded-full border border-border bg-background sm:absolute sm:bottom-0 sm:left-0 sm:block"
            />

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-1">
              <div>
                <p className="font-sans text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
                  Depart
                </p>
                <p
                  className={cn(
                    DESTINATION_FONT,
                    "text-2xl leading-tight text-foreground tabular-nums"
                  )}
                >
                  {item.startTime}
                </p>
              </div>
              <div>
                <p className="font-sans text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
                  Arrive
                </p>
                <p
                  className={cn(
                    DESTINATION_FONT,
                    "text-2xl leading-tight text-foreground tabular-nums"
                  )}
                >
                  {item.endTime}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {duration && (
                <div className="inline-flex items-center gap-1 border border-border bg-background px-2 py-0.5 font-sans text-[11px] font-medium text-foreground tabular-nums">
                  <ClockIcon className="size-3 text-primary" aria-hidden />
                  {duration}
                </div>
              )}

              {/* Subtle barcode motif to evoke a real boarding stub. */}
              <div
                aria-hidden
                className="flex h-6 items-stretch gap-1 overflow-hidden opacity-45"
              >
                {BARCODE_WEIGHTS.map((widthClass, index) => (
                  <span
                    key={index}
                    className={cn("bg-foreground", widthClass)}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </article>
    )
  }

  // 2) LODGING: Warm brass-accented hotel keycard & reservation folio voucher.
  if (item.kind === "lodging") {
    return (
      <article
        className={cn(
          frameClass,
          "bg-amber-500/[0.03] dark:bg-amber-400/[0.035]"
        )}
      >
        <ConflictRibbon overlappingItems={overlappingItems} />

        {/* Keycard magnetic stripe accent along the top. */}
        <div
          className="h-1.5 bg-gradient-to-r from-amber-600/80 via-amber-400/75 to-amber-700/80"
          aria-hidden
        />

        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="border-amber-600/35 bg-amber-500/12 font-sans text-[10px] tracking-[0.18em] text-amber-800 uppercase dark:text-amber-300"
                >
                  <BedDoubleIcon className="size-3" aria-hidden />
                  Stay folio
                </Badge>
                <span className="inline-flex items-center gap-1 font-sans text-[11px] text-amber-700/80 dark:text-amber-300/80">
                  <KeyRoundIcon className="size-3" aria-hidden />
                  KEY #{stopTag}
                </span>
              </div>

              <h3
                className={cn(
                  DESTINATION_FONT,
                  "text-2xl leading-tight break-words text-foreground"
                )}
              >
                {item.title}
              </h3>
            </div>

            {/* Hotel keycard check-in time and check-out date stamp block. */}
            <div className="shrink-0 space-y-0.5 border border-amber-600/30 bg-background/80 px-3 py-2 text-end">
              <p className="font-sans text-xs font-semibold text-foreground tabular-nums">
                {formatTimeRange(item.startTime, item.endTime)}
              </p>
              {duration && (
                <p className="font-sans text-[10px] tracking-wider text-muted-foreground uppercase tabular-nums">
                  {duration} window
                </p>
              )}
              {item.checkOutDate && (
                <p className="text-xs text-foreground">
                  Check-out{" "}
                  <time dateTime={item.checkOutDate} className="font-semibold">
                    {formatDayHeading(item.checkOutDate)}
                  </time>
                </p>
              )}
            </div>
          </div>

          {item.location && (
            <div className="flex items-start gap-2 border border-amber-600/20 bg-background/70 px-3 py-2 text-sm text-foreground">
              <MapPinIcon
                className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden
              />
              <span className="min-w-0 break-words">{item.location}</span>
            </div>
          )}

          {item.note && (
            <div className="flex items-start gap-2 border-s-2 border-amber-500/60 bg-muted/40 px-3 py-2 font-sans text-xs text-muted-foreground">
              <StickyNoteIcon
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden
              />
              <p className="min-w-0 break-words whitespace-pre-wrap">
                {item.note}
              </p>
            </div>
          )}

          <CardFooterBar {...footerProps} />
        </div>
      </article>
    )
  }

  // 3) ACTIVITY: Numbered Swiss editorial city dispatch card.
  return (
    <article className={cn(frameClass, "border-s-[3px] border-s-emerald-600")}>
      <ConflictRibbon overlappingItems={overlappingItems} />

      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="border-emerald-600/35 bg-emerald-500/10 font-sans text-[10px] tracking-[0.18em] text-emerald-800 uppercase dark:text-emerald-300"
              >
                <CompassIcon className="size-3" aria-hidden />
                Activity
              </Badge>
              <span className="font-sans text-[11px] tracking-widest text-muted-foreground uppercase tabular-nums">
                Stop {stopTag}
              </span>
            </div>

            <h3
              className={cn(
                DESTINATION_FONT,
                "text-2xl leading-tight break-words text-foreground"
              )}
            >
              {item.title}
            </h3>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-0.5 border border-border bg-muted/40 px-3 py-1.5">
            <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-foreground tabular-nums">
              <ClockIcon className="size-3 text-emerald-600" aria-hidden />
              {formatTimeRange(item.startTime, item.endTime)}
            </span>
            {duration && (
              <span className="font-sans text-[10px] tracking-wider text-muted-foreground uppercase tabular-nums">
                {duration}
              </span>
            )}
          </div>
        </div>

        {item.location && (
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <MapPinIcon
              className="mt-0.5 size-4 shrink-0 text-emerald-600/80 dark:text-emerald-400/80"
              aria-hidden
            />
            <span className="min-w-0 break-words">{item.location}</span>
          </p>
        )}

        {item.note && (
          <div className="flex items-start gap-2 border-s-2 border-emerald-600/40 bg-muted/35 px-3 py-2 text-sm text-muted-foreground">
            <StickyNoteIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <p className="min-w-0 break-words whitespace-pre-wrap">
              {item.note}
            </p>
          </div>
        )}

        <CardFooterBar {...footerProps} />
      </div>
    </article>
  )
}
