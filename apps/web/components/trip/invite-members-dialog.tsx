"use client"

// Button + Radix Dialog popup for inviting people to a trip (US-06).

import { UserPlusIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog"

import { InviteForm } from "@/components/trip/invite-form"
import type { TripDetails } from "@/lib/trips"

type Props = {
  trip: TripDetails
  currentUserId: string
}

export function InviteMembersDialog({ trip, currentUserId }: Props) {
  // Matches MembersSection's rule: only the organizer (or any member if the organizer deleted their
  // account) sees the invite control (US-06 AC3).
  const canInvite =
    trip.organizerId === currentUserId || trip.organizerId === null

  if (!canInvite) return null

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <UserPlusIcon className="size-3.5" aria-hidden />
          Invite members
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite people</DialogTitle>
          <DialogDescription>
            Add people by email. New users get an email with a link to join;
            people who already have an account see the invitation on My trips.
            You can also copy the link and send it yourself.
          </DialogDescription>
        </DialogHeader>
        <InviteForm tripId={trip.id} />
      </DialogContent>
    </Dialog>
  )
}
