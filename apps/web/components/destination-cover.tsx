import { cn } from "@workspace/ui/lib/utils"

import { destinationColor } from "@/lib/trip-display"

// Condensed display face for destination names, like a departures board (set up in app/layout).
export const DESTINATION_FONT =
  "font-(family-name:--font-display) [font-stretch:75%] font-bold tracking-tight"

// The coloured block behind a destination's name on trip cards, invitations and the trip page.
// Each city keeps its own colour; past trips are greyed out. Issue #56 will add city photos, with
// this colour as the fallback.
export function DestinationCover({
  city,
  muted = false,
  className,
  children,
}: {
  city: string
  muted?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(
        "flex flex-col justify-end text-white",
        muted && "saturate-[.35]",
        className
      )}
      style={{ backgroundColor: destinationColor(city) }}
    >
      {children}
    </div>
  )
}
