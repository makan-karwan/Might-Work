import type { Metadata } from "next"
import Link from "next/link"
import { CircleAlertIcon, MailXIcon } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"

import { InvitationCard } from "@/components/invitations/invitation-card"
import { SwitchAccountButton } from "@/components/invitations/switch-account-button"
import { INVITATION_NOT_FOUND } from "@/lib/invitation-messages"
import { getInvitation } from "@/lib/invitations"
import { invitationPath, MY_TRIPS_PATH } from "@/lib/paths"
import { requireUser } from "@/lib/session"

type Props = { params: Promise<{ invitationId: string }> }

export const metadata: Metadata = { title: "Invitation" }

// The page an invitation link opens (US-07). Someone without an account is asked to register
// first and comes back here; then they see the trip and can accept the invitation.
export default async function InvitationPage({ params }: Props) {
  const { invitationId } = await params
  const path = invitationPath(invitationId)
  const user = await requireUser(path)
  const invitation = await getInvitation(invitationId)

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6">
      {invitation.ok ? (
        <InvitationCard invitation={invitation.data} />
      ) : invitation.error === INVITATION_NOT_FOUND ? (
        <NoLongerValid email={user.email} returnTo={path} />
      ) : (
        <Alert variant="destructive" className="max-w-md">
          <CircleAlertIcon />
          <AlertTitle role="heading" aria-level={1}>
            This invitation could not be loaded
          </AlertTitle>
          <AlertDescription>{invitation.error}</AlertDescription>
        </Alert>
      )}
    </div>
  )
}

// An invitation that was already accepted, or was sent to another email address (US-07).
function NoLongerValid({
  email,
  returnTo,
}: {
  email: string
  returnTo: string
}) {
  return (
    <Empty className="max-w-lg flex-none border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MailXIcon />
        </EmptyMedia>
        <EmptyTitle role="heading" aria-level={1}>
          Invitation no longer valid
        </EmptyTitle>
        <EmptyDescription>
          It has already been accepted, or it was sent to a different email
          address. You&apos;re logged in as{" "}
          <strong className="text-foreground">{email}</strong>.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="sm:flex-row sm:justify-center">
        <Button asChild>
          <Link href={MY_TRIPS_PATH}>Go to my trips</Link>
        </Button>
        <SwitchAccountButton returnTo={returnTo} />
      </EmptyContent>
    </Empty>
  )
}
