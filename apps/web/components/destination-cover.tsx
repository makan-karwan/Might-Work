import { cn } from "@workspace/ui/lib/utils"

import { destinationColor } from "@/lib/trip-display"

// Bold display styling in Inter for destination names, day stamps and card headings.
export const DESTINATION_FONT = "font-sans font-bold tracking-tight"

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
