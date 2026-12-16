import type { Metadata } from "next"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

import { FinishSignUpForm } from "@/components/invitations/finish-sign-up-form"
import { InvitationsLive } from "@/components/invitations/invitations-live"
import { listMyInvitations } from "@/lib/invitations"
import { INVITATIONS_PATH } from "@/lib/paths"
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

  return <InvitationsLive initialInvitations={invitations} />
}
