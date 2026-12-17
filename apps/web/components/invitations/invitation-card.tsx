import Link from "next/link"
import { CalendarDaysIcon, UsersIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { cn } from "@workspace/ui/lib/utils"

import {
  DESTINATION_FONT,
  DestinationCover,
} from "@/components/destination-cover"
import { AcceptInvitationButton } from "@/components/invitations/accept-invitation-button"
import { formatDateRange, tripLengthInDays } from "@/lib/dates"
import type { MyInvitation } from "@/lib/invitations"
import { MY_TRIPS_PATH } from "@/lib/paths"
import { countLabel } from "@/lib/trip-display"

// One invitation, opened from its link (US-07): what the trip is, who sent it, and Accept.
export function InvitationCard({ invitation }: { invitation: MyInvitation }) {
  const days = tripLengthInDays(invitation.startDate, invitation.endDate)

  return (
    <Card className="w-full max-w-md gap-0 pt-0">
      <DestinationCover
        city={invitation.city}
        className="h-40 px-(--card-spacing) py-6"
      >
        <p
          className={cn(DESTINATION_FONT, "text-5xl leading-none break-words")}
        >
          {invitation.city}
        </p>
        <p className="mt-1 text-sm text-white/85">{invitation.country}</p>
      </DestinationCover>
      <CardHeader className="pt-(--card-spacing)">
        <CardTitle role="heading" aria-level={1}>
          You&apos;re invited
        </CardTitle>
        <CardDescription>
          {invitation.invitedByName ?? "Someone"} invited you to plan this trip
          together on Rebaz.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-6">
        <dl className="grid gap-3 text-sm">
          <div className="flex items-center gap-3">
            <dt>
              <CalendarDaysIcon
                className="size-4 text-muted-foreground"
                aria-hidden
              />
              <span className="sr-only">Dates</span>
            </dt>
            <dd>
              {formatDateRange(invitation.startDate, invitation.endDate)} ·{" "}
              {countLabel(days, "day")}
            </dd>
          </div>
          <div className="flex items-center gap-3">
            <dt>
              <UsersIcon className="size-4 text-muted-foreground" aria-hidden />
              <span className="sr-only">Members</span>
            </dt>
            <dd>{countLabel(invitation.memberCount, "member")} so far</dd>
          </div>
        </dl>
      </CardContent>
      <CardFooter className="flex-col gap-2 pt-(--card-spacing)">
        <AcceptInvitationButton
          invitationId={invitation.id}
          city={invitation.city}
        />
        <Button variant="ghost" className="w-full" asChild>
          <Link href={MY_TRIPS_PATH}>Not now</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}
