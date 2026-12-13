import { CircleAlertIcon, CrownIcon, MailIcon } from "lucide-react"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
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
import { MemberAvatar } from "@/components/member-avatar"
import { CopyLinkButton } from "@/components/trip/copy-link-button"
import { InviteForm } from "@/components/trip/invite-form"
import type { TripInvitation } from "@/lib/invitations"
import type { Result } from "@/lib/result"
import { countLabel } from "@/lib/trip-display"
import type { TripDetails } from "@/lib/trips"

// The trip's members and pending invitations (US-06). Only the organizer sees the Invite form
// (US-06 AC3). This is the page's choice, not access control: invite_to_trip() in the database
// accepts any member (lib/invitations.ts), so do not rely on it for security.
export function MembersSection({
  trip,
  invitations,
  currentUserId,
}: {
  trip: TripDetails
  invitations: Result<TripInvitation[]>
  currentUserId: string
}) {
  // If the organizer deleted their account, the trip has none (organizerId is null); then any
  // member may invite, as the database allows, so the trip can still grow.
  const canInvite = trip.organizerId === currentUserId || trip.organizerId === null
  const organizer = trip.members.find((member) => member.role === "organizer")
  const pending = invitations.ok ? invitations.data : []

  return (
    <section aria-labelledby="members-title" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <Card>
        <CardHeader>
          <CardTitle id="members-title" role="heading" aria-level={2}>
            Members
          </CardTitle>
          <CardDescription>
            {countLabel(trip.members.length, "person", "people")} on this trip. Everyone here can see
            and plan it.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <ItemGroup className="gap-1">
            {trip.members.map((member) => (
              <Item key={member.id} role="listitem" size="sm" className="px-0">
                <ItemMedia>
                  <MemberAvatar id={member.id} name={member.name} />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle className="normal-case tracking-normal text-sm font-medium">
                    {member.name}
                    {member.id === currentUserId && (
                      <span className="font-normal text-muted-foreground">(you)</span>
                    )}
                  </ItemTitle>
                  <ItemDescription className="truncate">{member.email}</ItemDescription>
                </ItemContent>
                {member.role === "organizer" && (
                  <ItemActions>
                    <Badge variant="secondary">
                      <CrownIcon aria-hidden />
                      Organizer
                    </Badge>
                  </ItemActions>
                )}
              </Item>
            ))}
          </ItemGroup>

          {pending.length > 0 && (
            <>
              <Separator />
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Waiting to join ({pending.length})
                </h3>
                <ItemGroup className="gap-1">
                  {pending.map((invitation) => (
                    <Item key={invitation.id} role="listitem" size="sm" className="px-0">
                      <ItemMedia variant="icon">
                        <MailIcon className="text-muted-foreground" aria-hidden />
                      </ItemMedia>
                      <ItemContent className="min-w-0">
                        <ItemTitle className="max-w-full normal-case tracking-normal text-sm font-medium">
                          <span className="truncate">{invitation.email}</span>
                        </ItemTitle>
                        <ItemDescription>
                          Invited{invitation.invitedByName && ` by ${invitation.invitedByName}`} on{" "}
                          <LocalDate value={invitation.sentAt} />
                        </ItemDescription>
                      </ItemContent>
                      {/* On phones the button moves under the text, so the text is not squeezed. */}
                      <ItemActions className="max-sm:basis-full max-sm:justify-end">
                        <CopyLinkButton invitationId={invitation.id} email={invitation.email} />
                      </ItemActions>
                    </Item>
                  ))}
                </ItemGroup>
              </div>
            </>
          )}

          {!invitations.ok && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>
                Pending invitations could not be loaded: {invitations.error}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle role="heading" aria-level={2}>
            Invite people
          </CardTitle>
          <CardDescription>
            {canInvite
              ? "Add people by email. New users get an email with a link to join; people who already have an account see the invitation on My trips. You can also copy the link and send it yourself."
              : `Ask the organizer${organizer ? `, ${organizer.name},` : ""} to invite people to this trip.`}
          </CardDescription>
        </CardHeader>
        {canInvite && (
          <CardContent>
            <InviteForm tripId={trip.id} />
          </CardContent>
        )}
      </Card>
    </section>
  )
}
