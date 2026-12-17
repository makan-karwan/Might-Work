import { cn } from "@workspace/ui/lib/utils"

import { CoverPhoto } from "@/components/cover-photo"
import { destinationColor } from "@/lib/trip-display"

// Bold display styling in Inter for destination names, day stamps and card headings.
export const DESTINATION_FONT = "font-sans font-bold tracking-tight"

// Keep the city colour beneath the photo and mute the whole cover for past trips.
// The cover is dark in both themes, so focus rings on it are always white.
export function DestinationCover({
  city,
  imageUrl,
  sizes,
  attribution,
  muted = false,
  className,
  children,
}: {
  city: string
  sizes?: string
  imageUrl?: string | null
  attribution?: React.ReactNode
  muted?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(
        "relative isolate flex flex-col justify-end overflow-hidden text-white [--ring:white]",
        muted && "saturate-[.35]",
        className
      )}
      style={{ backgroundColor: destinationColor(city) }}
    >
      {children}
      {imageUrl?.trim() && attribution && (
        <CoverPhoto key={imageUrl} imageUrl={imageUrl} sizes={sizes}>
          {attribution}
        </CoverPhoto>
      )}
    </div>
  )
}
