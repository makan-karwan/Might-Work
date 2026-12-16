"use client"

// Button + Radix Dialog popup for inviting people to a trip and viewing pending invitations (US-06).

import { MailIcon, UserPlusIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@workspace/ui/components/item"
import { Separator } from "@workspace/ui/components/separator"

import { LocalDate } from "@/components/local-date"
import { CopyLinkButton } from "@/components/trip/copy-link-button"
import { InviteForm } from "@/components/trip/invite-form"
import type { TripInvitation } from "@/lib/invitations"
import type { Result } from "@/lib/result"
import type { TripDetails } from "@/lib/trips"

type Props = {
  trip: TripDetails
  currentUserId: string
  invitations?: Result<TripInvitation[]>
  onInvited?: () => void
}

export function InviteMembersDialog({
  trip,
  currentUserId,
  invitations,
  onInvited,
}: Props) {
  // Only the organizer (or any member if the organizer deleted their account) sees the invite control (US-06 AC3).
  const canInvite =
    trip.organizerId === currentUserId || trip.organizerId === null

  if (!canInvite) return null

  const pending = invitations?.ok ? invitations.data : []

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <UserPlusIcon className="size-3.5" aria-hidden />
          Invite members
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Invite people</DialogTitle>
          <DialogDescription>
            Add people by email. New users get an email with a link to join;
            people who already have an account see the invitation on My trips.
            You can also copy the link and send it yourself.
          </DialogDescription>
        </DialogHeader>

        <InviteForm tripId={trip.id} onInvited={onInvited} />

        {pending.length > 0 && (
          <>
            <Separator />
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Waiting to join ({pending.length})
              </h3>
              <ItemGroup className="gap-1">
                {pending.map((invitation) => (
                  <Item
                    key={invitation.id}
                    role="listitem"
                    size="sm"
                    className="px-0"
                  >
                    <ItemMedia variant="icon">
                      <MailIcon
                        className="text-muted-foreground"
                        aria-hidden
                      />
                    </ItemMedia>
                    <ItemContent className="min-w-0">
                      <ItemTitle className="max-w-full text-sm font-medium tracking-normal normal-case">
                        <span className="truncate">{invitation.email}</span>
                      </ItemTitle>
                      <ItemDescription>
                        Invited
                        {invitation.invitedByName &&
                          ` by ${invitation.invitedByName}`}{" "}
                        on <LocalDate value={invitation.sentAt} />
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <CopyLinkButton
                        invitationId={invitation.id}
                        email={invitation.email}
                      />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
