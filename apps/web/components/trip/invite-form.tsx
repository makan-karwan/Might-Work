"use client"

import { useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { CircleCheckIcon, MailIcon, SendIcon } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Field, FieldError, FieldLabel } from "@workspace/ui/components/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
import { Spinner } from "@workspace/ui/components/spinner"

import { CopyLinkButton } from "@/components/trip/copy-link-button"
import { inviteToTrip } from "@/lib/invitations"
import { safeCall } from "@/lib/safe-call"

type SentInvitation = { id: string; email: string; emailed: boolean }

// Invite people by email (US-06). Only the trip's organizer sees this form (see InviteMembersDialog).
// Supabase emails the link to people without an account; people with one see the invitation on
// My trips. Either way the organizer can copy the link and send it themselves.
export function InviteForm({
  tripId,
  onInvited,
}: {
  tripId: string
  onInvited?: () => void
}) {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<SentInvitation | null>(null)
  const [isSending, startSending] = useTransition()

  // Sends the invitation, then reloads the members list so it shows as pending.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const address = email.trim().toLowerCase()
    if (!address) {
      setError("Enter an email address.")
      return
    }

    setError(null)
    startSending(async () => {
      const result = await safeCall(() => inviteToTrip(tripId, address))
      if (!result.ok) {
        setError(result.error)
        return
      }
      setSent({
        id: result.data.id,
        email: address,
        emailed: result.data.emailed,
      })
      setEmail("")
      if (onInvited) {
        onInvited()
      } else {
        router.refresh()
      }
    })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor="invite-email">Email address</FieldLabel>
        <InputGroup>
          <InputGroupAddon>
            <MailIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            id="invite-email"
            type="email"
            inputMode="email"
            autoComplete="off"
            placeholder="friend@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              setError(null)
            }}
            aria-invalid={!!error || undefined}
            aria-describedby={error ? "invite-email-error" : undefined}
          />
        </InputGroup>
        <FieldError id="invite-email-error">{error}</FieldError>
      </Field>

      <Button type="submit" disabled={isSending || !email.trim()}>
        {isSending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <SendIcon data-icon="inline-start" />
        )}
        Invite
      </Button>

      {sent && (
        <Alert>
          <CircleCheckIcon />
          <AlertTitle>{sent.email} is invited</AlertTitle>
          <AlertDescription>
            <p>
              {sent.emailed
                ? "We emailed them a link to join the trip."
                : "No email was sent. If they already have an account, they will see the invitation on My trips. You can also send them the link yourself."}
            </p>
            <CopyLinkButton invitationId={sent.id} email={sent.email} />
          </AlertDescription>
        </Alert>
      )}
    </form>
  )
}
