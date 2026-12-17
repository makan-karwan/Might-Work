import Image from "next/image"

import { cn } from "@workspace/ui/lib/utils"

import type { City } from "@/lib/destinations"
import { destinationColor } from "@/lib/trip-display"

// Wide enough for the largest place it is shown, the chosen city on the home page.
const PHOTO_SIZES = "(min-width: 640px) 36rem, 100vw"

// A city's photo (US-04), filling the box given by `className`. A city without one shows its own
// colour instead. The city's name is always next to it, so screen readers can skip the photo.
export function CityPhoto({
  city,
  className,
}: {
  city: City
  className: string
}) {
  return (
    <span
      className={cn("relative block overflow-hidden", className)}
      style={{ backgroundColor: destinationColor(city.city) }}
      aria-hidden
    >
      {city.imageUrl && (
        <Image
          src={city.imageUrl}
          alt=""
          fill
          sizes={PHOTO_SIZES}
          className="object-cover"
        />
      )}
    </span>
  )
}
