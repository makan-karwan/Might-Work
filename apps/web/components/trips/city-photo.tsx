"use client"

import Image from "next/image"
import { useState } from "react"

import { cn } from "@workspace/ui/lib/utils"

import { photoCredit } from "@/components/photo-credit"
import type { City } from "@/lib/destinations"
import { destinationColor } from "@/lib/trip-display"

// Wide enough for the largest place it is shown, the chosen city on the home page.
const PHOTO_SIZES = "(min-width: 640px) 36rem, 100vw"

type CityPhotoProps = {
  city: City
  children?: React.ReactNode
}

// A replacement image starts loading from scratch, including when credit becomes available.
export function CityPhoto({ city, children }: CityPhotoProps) {
  const credit = children
    ? photoCredit(city.imageCredit, "mt-1 block")
    : photoCredit(city.imageCredit, "block px-6 pt-3", city.imageSourceUrl)
  return (
    <CityPhotoContent
      key={credit ? city.imageUrl : null}
      city={city}
      credit={credit}
    >
      {children}
    </CityPhotoContent>
  )
}

// Search options supply their label alongside the thumbnail. Only the homepage can contain a link.
function CityPhotoContent({
  city,
  children,
  credit,
}: CityPhotoProps & {
  credit: React.ReactNode
}) {
  const [status, setStatus] = useState<"loading" | "loaded" | "failed">(
    "loading"
  )
  const thumbnail = Boolean(children)

  return (
    <>
      <span
        className={cn(
          "relative block overflow-hidden",
          thumbnail ? "size-10 shrink-0" : "h-56 w-full"
        )}
        style={{ backgroundColor: destinationColor(city.city) }}
        aria-hidden
      >
        {credit && city.imageUrl?.trim() && status !== "failed" && (
          <Image
            src={city.imageUrl}
            alt=""
            fill
            sizes={thumbnail ? "2.5rem" : PHOTO_SIZES}
            className="object-cover"
            style={{ opacity: status === "loaded" ? 1 : 0 }}
            onLoad={() => setStatus("loaded")}
            onError={() => setStatus("failed")}
          />
        )}
      </span>
      <span className="min-w-0 wrap-anywhere">
        {children}
        {status === "loaded" && credit}
      </span>
    </>
  )
}
