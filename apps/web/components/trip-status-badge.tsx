import { Badge } from "@workspace/ui/components/badge"
import { cn } from "@workspace/ui/lib/utils"

import { TRIP_STATUS_LABELS } from "@/lib/trip-display"
import type { TripStatus } from "@/lib/trips"

// A coloured dot for each trip state, so the state can be spotted at a glance.
const DOT_COLORS: Record<TripStatus, string> = {
  draft: "bg-current opacity-50",
  inviting: "bg-amber-500",
  planning: "bg-sky-500",
  ongoing: "bg-emerald-500",
  completed: "bg-current opacity-50",
}

// The trip's state from the P4 state machine: Draft, Inviting, Planning, Ongoing or Completed.
export function TripStatusBadge({
  status,
  className,
}: {
  status: TripStatus
  className?: string
}) {
  return (
    <Badge variant="secondary" className={className}>
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", DOT_COLORS[status])}
      />
      {TRIP_STATUS_LABELS[status]}
    </Badge>
  )
}
