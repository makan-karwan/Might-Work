"use client"

// Lets the trip organizer delete the trip or a non-organizer member leave it, behind a confirmation dialog.

import { useState, type MouseEvent } from "react"
import { useRouter } from "next/navigation"
import { CircleAlertIcon, LogOutIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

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
import { Button } from "@workspace/ui/components/button"

import { MY_TRIPS_PATH } from "@/lib/paths"
import { safeCall } from "@/lib/safe-call"
import { deleteTrip, leaveTrip, type TripDetails } from "@/lib/trips"

type Props = {
  trip: TripDetails
  currentUserId: string
}

export function TripMembershipAction({ trip, currentUserId }: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState("")

  const isOrganizer = trip.organizerId === currentUserId
  const tripLabel = trip.title ? `${trip.title} (${trip.city})` : trip.city

  // Keeps the dialog open while submitting so errors stay visible without losing context.
  async function handleConfirm(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    setError("")
    setIsPending(true)

    const result = await safeCall(() =>
      isOrganizer ? deleteTrip(trip.id) : leaveTrip(trip.id)
    )

    if (!result.ok) {
      setError(result.error)
      toast.error(result.error)
      setIsPending(false)
      return
    }

    setOpen(false)
    setIsPending(false)
    toast.success(
      isOrganizer ? `Deleted trip to ${trip.city}` : `Left trip to ${trip.city}`
    )
    router.replace(MY_TRIPS_PATH)
    router.refresh()
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isPending) return
        setOpen(nextOpen)
        if (!nextOpen) setError("")
      }}
    >
      <AlertDialogTrigger asChild>
        <Button type="button" size="sm" variant="destructive">
          {isOrganizer ? (
            <>
              <Trash2Icon className="size-3.5" aria-hidden />
              Delete trip
            </>
          ) : (
            <>
              <LogOutIcon className="size-3.5" aria-hidden />
              Leave trip
            </>
          )}
        </Button>
      </AlertDialogTrigger>

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isOrganizer ? "Delete this trip?" : "Leave this trip?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isOrganizer
              ? `This permanently deletes ${tripLabel}, including its shared itinerary, expenses, and pending invitations, for everyone. This cannot be undone.`
              : `You will be removed from ${tripLabel} and will no longer see its itinerary or expenses unless someone invites you again.`}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={isPending}
            onClick={handleConfirm}
          >
            {isPending
              ? isOrganizer
                ? "Deleting…"
                : "Leaving…"
              : isOrganizer
                ? "Delete trip"
                : "Leave trip"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
