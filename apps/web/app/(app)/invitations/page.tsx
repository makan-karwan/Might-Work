import type { Metadata } from "next"
import Link from "next/link"
import { CircleAlertIcon, InboxIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"

import { FinishSignUpForm } from "@/components/invitations/finish-sign-up-form"
import { PageHeader } from "@/components/page-header"
import { InvitationList } from "@/components/trips/invitation-list"
import { listMyInvitations } from "@/lib/invitations"
import { INVITATIONS_PATH, MY_TRIPS_PATH } from "@/lib/paths"
import { requireUser } from "@/lib/session"

export const metadata: Metadata = { title: "Invitations" }

// Where the invitation email leads (US-07, see README > Invitation emails). Supabase has already
// created the person's account and logged them in, so first they choose their name and password;
// then they see every invitation waiting for them.
export default async function InvitationsPage() {
  const user = await requireUser(INVITATIONS_PATH)

  if (user.needsSetup) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle role="heading" aria-level={1}>
              Finish signing up
            </CardTitle>
            <CardDescription>
              You were invited to plan a trip on Rebaz as {user.email}. Choose your name and a
              password now: the link in the email only works once. Then you can accept the
              invitation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FinishSignUpForm />
          </CardContent>
        </Card>
      </div>
    )
  }

  const invitations = await listMyInvitations()

  return (
    <div className="flex flex-col gap-10">
      <PageHeader title="Invitations" description="Trips you've been invited to join." />
      {!invitations.ok ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Your invitations could not be loaded</AlertTitle>
          <AlertDescription>{invitations.error}</AlertDescription>
        </Alert>
      ) : invitations.data.length > 0 ? (
        <InvitationList invitations={invitations.data} />
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <InboxIcon />
            </EmptyMedia>
            <EmptyTitle>No invitations right now</EmptyTitle>
            <EmptyDescription>
              When someone invites you to a trip, the invitation shows up here and on My trips.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link href={MY_TRIPS_PATH}>Go to my trips</Link>
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </div>
  )
}
