"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { CheckIcon, CircleAlertIcon } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Spinner } from "@workspace/ui/components/spinner"

import { INVITATION_NOT_FOUND } from "@/lib/invitation-messages"
import { acceptInvitation } from "@/lib/invitations"
import { tripPath } from "@/lib/paths"
import { safeCall } from "@/lib/safe-call"

// Accept an invitation (US-07): the person joins the trip, which opens and from now on appears
// on their My trips.
export function AcceptInvitationButton({
  invitationId,
  city,
}: {
  invitationId: string
  city: string
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [isAccepting, startAccepting] = useTransition()

  // Joins the trip, then opens it.
  function accept() {
    setError(null)
    startAccepting(async () => {
      const result = await safeCall(() => acceptInvitation(invitationId))
      // Already used (for example in another tab): reload, and the page says it is no longer valid.
      if (!result.ok && result.error === INVITATION_NOT_FOUND) {
        router.refresh()
        return
      }
      if (!result.ok) {
        setError(result.error)
        return
      }
      toast.success(`You joined the trip to ${city}`)
      router.push(tripPath(result.data.tripId))
    })
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <Button className="w-full" onClick={accept} disabled={isAccepting}>
        {isAccepting ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <CheckIcon data-icon="inline-start" />
        )}
        Accept invitation
      </Button>
      {error && (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  )
}
