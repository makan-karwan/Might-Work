import { CalendarDaysIcon, MapPinIcon } from "lucide-react"

import { AvatarGroup, AvatarGroupCount } from "@workspace/ui/components/avatar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { cn } from "@workspace/ui/lib/utils"

import {
  DESTINATION_FONT,
  DestinationCover,
} from "@/components/destination-cover"
import { MemberAvatar } from "@/components/member-avatar"
import { TripStatusBadge } from "@/components/trip-status-badge"
import { formatDateRange, tripLengthInDays } from "@/lib/dates"
import { countLabel } from "@/lib/trip-display"
import type { TripDetails } from "@/lib/trips"

// Show at most this many faces in the header; the Members section lists everyone.
const MAX_AVATARS = 5

// The top of the trip page: destination, dates, status and who is going.
export function TripHeader({ trip }: { trip: TripDetails }) {
  const days = tripLengthInDays(trip.startDate, trip.endDate)
  const shown = trip.members.slice(0, MAX_AVATARS)
  const hidden = trip.members.length - shown.length

  return (
    <DestinationCover
      city={trip.city}
      imageUrl={trip.imageUrl}
      attribution={
        trip.imageCredit &&
        trip.imageSourceUrl && (
          <a
            href={trip.imageSourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="max-w-full self-end text-xs break-words underline underline-offset-2"
          >
            Photo: {trip.imageCredit}
          </a>
        )
      }
      muted={trip.status === "completed"}
      className="min-h-52 gap-6 p-6 md:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex min-w-0 flex-col gap-3">
          <TripStatusBadge status={trip.status} className="text-white" />
          <div className="flex min-w-0 flex-col gap-1">
            {trip.title && (
              <p className="truncate text-sm font-medium text-white/85">
                {trip.title}
              </p>
            )}
            <h1
              className={cn(
                DESTINATION_FONT,
                "text-5xl leading-none break-words md:text-7xl"
              )}
            >
              {trip.city}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-white/85">
            <span className="flex items-center gap-1.5">
              <MapPinIcon className="size-3.5" aria-hidden />
              {trip.country}
            </span>
            <span className="flex items-center gap-1.5">
              <CalendarDaysIcon className="size-3.5" aria-hidden />
              {formatDateRange(trip.startDate, trip.endDate)}
            </span>
            <span>{countLabel(days, "day")}</span>
          </div>
        </div>

        <AvatarGroup
          role="group"
          className="-space-x-1"
          aria-label={`${countLabel(trip.members.length, "member")} on this trip`}
        >
          {shown.map((member) => (
            <Tooltip key={member.id}>
              <TooltipTrigger asChild>
                <MemberAvatar
                  id={member.id}
                  name={member.name}
                  labelled
                  className="ring-2 ring-white/80"
                />
              </TooltipTrigger>
              <TooltipContent>{member.name}</TooltipContent>
            </Tooltip>
          ))}
          {hidden > 0 && (
            <AvatarGroupCount className="bg-black/30 text-xs font-medium text-white ring-white/80">
              +{hidden}
              <span className="sr-only"> more</span>
            </AvatarGroupCount>
          )}
        </AvatarGroup>
      </div>
    </DestinationCover>
  )
}
