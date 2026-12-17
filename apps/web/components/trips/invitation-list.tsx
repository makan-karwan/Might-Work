import Link from "next/link"
import { MailIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@workspace/ui/components/item"

import { formatDateRange } from "@/lib/dates"
import type { MyInvitation } from "@/lib/invitations"
import { invitationPath } from "@/lib/paths"
import { countLabel } from "@/lib/trip-display"

// Invitations waiting for the logged-in user (US-07): on My trips and on the invitations page.
// Each one opens the invitation, where it can be accepted.
export function InvitationList({
  invitations,
}: {
  invitations: MyInvitation[]
}) {
  return (
    <ItemGroup className="gap-3">
      {invitations.map((invitation) => (
        <Item
          key={invitation.id}
          role="listitem"
          variant="outline"
          className="bg-card"
        >
          <ItemMedia variant="icon">
            <MailIcon aria-hidden />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>
              {invitation.city}, {invitation.country}
            </ItemTitle>
            <ItemDescription>
              {invitation.invitedByName ?? "Someone"} invited you ·{" "}
              {formatDateRange(invitation.startDate, invitation.endDate)} ·{" "}
              {countLabel(invitation.memberCount, "member")}
            </ItemDescription>
          </ItemContent>
          {/* On phones the button moves under the text, so the dates stay readable. */}
          <ItemActions className="max-sm:basis-full max-sm:justify-end">
            <Button size="sm" asChild>
              <Link href={invitationPath(invitation.id)}>View invitation</Link>
            </Button>
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  )
}
