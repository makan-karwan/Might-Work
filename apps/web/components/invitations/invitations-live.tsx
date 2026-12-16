"use client"

import { useState } from "react"
import Link from "next/link"
import { CircleAlertIcon, InboxIcon } from "lucide-react"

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

import { PageHeader } from "@/components/page-header"
import { LiveActivityBar } from "@/components/trip/live-activity-bar"
import { InvitationList } from "@/components/trips/invitation-list"
import { useMyTripsLive } from "@/hooks/use-my-trips-live"
import type { MyInvitation } from "@/lib/invitations"
import { MY_TRIPS_PATH } from "@/lib/paths"
import type { Result } from "@/lib/result"

type InvitationsLiveProps = {
  initialInvitations: Result<MyInvitation[]>
}

// Live-updating Invitations view with 5-second background polling (T7, US-07).
export function InvitationsLive({ initialInvitations }: InvitationsLiveProps) {
  const [invitations, setInvitations] = useState(initialInvitations)
  const { connectionState } = useMyTripsLive((snapshot) => {
    setInvitations({ ok: true, data: snapshot.invitations })
  })

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Invitations"
        description="Trips you've been invited to join."
      />
      <LiveActivityBar connectionState={connectionState} />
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
              When someone invites you to a trip, the invitation shows up here
              and on My trips.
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
