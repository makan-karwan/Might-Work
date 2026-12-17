"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

import { CityPhoto } from "@/components/trips/city-photo"
import { CitySearch } from "@/components/trips/city-search"
import type { City } from "@/lib/destinations"
import { newTripPath } from "@/lib/paths"
import { cityLocation } from "@/lib/trip-display"

// The city search on the home page (US-04). Choosing a city offers to plan a trip there; a visitor
// is asked to log in or register first, and the city is still filled in afterwards.
export function DestinationFinder() {
  const [city, setCity] = useState<City | null>(null)
  // The list itself says "No destination found", so there is nothing more to do here.
  const ignore = () => {}

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label
          htmlFor="home-city"
          className="text-xs font-semibold tracking-wider uppercase"
        >
          Destination
        </label>
        <CitySearch
          id="home-city"
          value={city}
          onChange={setCity}
          onNoMatch={ignore}
          onClose={ignore}
        />
      </div>

      {city && (
        <div className="flex flex-col border bg-card">
          <CityPhoto city={city} className="h-56 w-full" />
          <div className="flex flex-wrap items-center justify-between gap-4 p-6">
            <div>
              <h2 className="text-2xl font-semibold">{city.city}</h2>
              <p className="text-sm text-muted-foreground">
                {cityLocation(city)}
              </p>
            </div>
            <Button asChild>
              <Link href={newTripPath(city.id)}>
                Plan a trip
                <ArrowRightIcon data-icon="inline-end" />
              </Link>
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
