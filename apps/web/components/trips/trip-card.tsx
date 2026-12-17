import Link from "next/link"
import { ListChecksIcon, UsersIcon } from "lucide-react"

import { Card, CardContent } from "@workspace/ui/components/card"
import { cn } from "@workspace/ui/lib/utils"

import {
  DESTINATION_FONT,
  DestinationCover,
} from "@/components/destination-cover"
import { photoCredit } from "@/components/photo-credit"
import { TripStatusBadge } from "@/components/trip-status-badge"
import { formatDateRange, tripLengthInDays } from "@/lib/dates"
import { tripPath } from "@/lib/paths"
import { countLabel } from "@/lib/trip-display"
import type { TripSummary } from "@/lib/trips"

// One trip on My trips (US-08): its destination, dates and status, and who and what is on it.
// The whole card opens the trip.
export function TripCard({ trip }: { trip: TripSummary }) {
  const days = tripLengthInDays(trip.startDate, trip.endDate)

  return (
    <Link
      href={tripPath(trip.id)}
      className="group/trip block h-full outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <Card
        size="sm"
        className="h-full gap-0 py-0 transition-shadow group-hover/trip:shadow-md"
      >
        <DestinationCover
          city={trip.city}
          imageUrl={trip.imageUrl}
          attribution={photoCredit(trip.imageCredit, "mt-2")}
          sizes="(min-width: 1024px) 24rem, (min-width: 640px) 50vw, 100vw"
          muted={trip.status === "completed"}
          className="min-h-32 px-(--card-spacing) py-4"
        >
          <p className={cn(DESTINATION_FONT, "truncate text-4xl leading-none")}>
            {trip.city}
          </p>
          <p className="mt-1 truncate text-sm text-white/80">{trip.country}</p>
        </DestinationCover>
        <CardContent className="flex flex-1 flex-col gap-4 py-(--card-spacing)">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              {trip.title && (
                <p className="truncate font-medium">{trip.title}</p>
              )}
              <p>{formatDateRange(trip.startDate, trip.endDate)}</p>
              <p className="text-muted-foreground">{countLabel(days, "day")}</p>
            </div>
            <TripStatusBadge status={trip.status} className="mt-1" />
          </div>
          <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <UsersIcon className="size-3.5" aria-hidden />
              {countLabel(trip.memberCount, "member")}
            </span>
            <span className="flex items-center gap-1.5">
              <ListChecksIcon className="size-3.5" aria-hidden />
              {countLabel(trip.itemCount, "item")} planned
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}
