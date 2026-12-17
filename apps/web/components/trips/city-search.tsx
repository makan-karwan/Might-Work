"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronsUpDownIcon, MapPinIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@workspace/ui/components/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { Spinner } from "@workspace/ui/components/spinner"
import { cn } from "@workspace/ui/lib/utils"

import { CityPhoto } from "@/components/trips/city-photo"
import { PICKER_TRIGGER } from "@/components/trips/picker-trigger"
import { searchCities, type City } from "@/lib/destinations"
import { safeCall } from "@/lib/safe-call"
import { cityLocation, countLabel } from "@/lib/trip-display"
import { NO_DESTINATION_FOUND } from "@/lib/trip-form"

// Search once the person stops typing for this long, so "Istanbul" sends one search, not eight.
const SEARCH_DELAY_MS = 250

type Search =
  | { status: "idle" }
  | { status: "searching" }
  | { status: "found"; cities: City[] }
  | { status: "failed"; message: string }

// The destination picker on the home page and Create a trip (US-04): a shadcn combobox that searches
// the city list as the person types and shows up to six matches with their photo and country.
export function CitySearch({
  id,
  value,
  onChange,
  onNoMatch,
  onClose,
  invalid = false,
  describedBy,
}: {
  id: string
  value: City | null
  onChange: (city: City) => void
  // The text of the latest search if it found no city. Null again as soon as a newer search starts.
  onNoMatch: (text: string | null) => void
  onClose: () => void
  invalid?: boolean
  describedBy?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState<Search>({ status: "idle" })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latestSearch = useRef(0)

  // Stop a waiting search when the form goes away.
  useEffect(() => () => clearTimeout(timer.current), [])

  // Starts a new search for what the person typed. Answers to older searches are ignored.
  function onQueryChange(text: string) {
    setQuery(text)
    clearTimeout(timer.current)
    const searchId = ++latestSearch.current
    const trimmed = text.trim()
    // The last answer is out of date from here on, even if this search fails or is never sent.
    onNoMatch(null)

    if (!trimmed) {
      setSearch({ status: "idle" })
      return
    }
    // Older results disappear while searching, so Enter can never pick a city for older text.
    setSearch({ status: "searching" })
    timer.current = setTimeout(
      () => runSearch(trimmed, searchId),
      SEARCH_DELAY_MS
    )
  }

  // Runs one search. A request that fails outright counts as a failed search, so the list says
  // so instead of showing "Searching…" forever; typing again tries again.
  async function runSearch(text: string, searchId: number) {
    const result = await safeCall(() => searchCities(text))
    if (searchId !== latestSearch.current) return

    if (!result.ok) {
      setSearch({ status: "failed", message: result.error })
      return
    }
    setSearch({ status: "found", cities: result.data })
    if (result.data.length === 0) onNoMatch(text)
  }

  // Picks a city and closes the list.
  function pick(city: City) {
    onChange(city)
    setOpen(false)
    onClose()
  }

  const cities = search.status === "found" ? search.cities : []

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) onClose()
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          data-empty={!value}
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={PICKER_TRIGGER}
        >
          {value ? (
            <span className="flex min-w-0 items-center gap-2">
              <MapPinIcon className="text-muted-foreground" aria-hidden />
              <span className="truncate">
                {value.city}, {cityLocation(value)}
              </span>
            </span>
          ) : (
            <span>Search for a city</span>
          )}
          <ChevronsUpDownIcon className="text-muted-foreground" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-64 p-0"
      >
        {/* The server already filters, sorts and limits the cities, so cmdk must not. */}
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Type a city, e.g. Istanbul"
            aria-label="City name"
            value={query}
            onValueChange={onQueryChange}
          />
          <CommandList>
            {/* Shown while there is no city to list: a hint, the spinner, the error or no match. */}
            {cities.length === 0 && (
              <CommandEmpty
                className={cn(
                  "flex items-center justify-center gap-2 px-3 text-muted-foreground",
                  search.status === "failed" && "text-destructive"
                )}
              >
                {search.status === "searching" && <Spinner />}
                {statusText(search)}
              </CommandEmpty>
            )}
            {cities.length > 0 && (
              <CommandGroup heading="Cities">
                {cities.map((city) => (
                  <CommandItem
                    key={city.id}
                    value={String(city.id)}
                    data-checked={value?.id === city.id}
                    onSelect={() => pick(city)}
                  >
                    <CityPhoto city={city}>
                      {city.city}{" "}
                      <span className="text-muted-foreground group-data-[selected=true]/command-item:text-foreground">
                        {cityLocation(city)}
                      </span>
                    </CityPhoto>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
        {/* Screen readers hear how many cities were found, "No destination found" or the error. */}
        <p className="sr-only" aria-live="polite">
          {announcement(search)}
        </p>
      </PopoverContent>
    </Popover>
  )
}

// The line shown in the list while there are no cities to show.
function statusText(search: Search): string {
  switch (search.status) {
    case "idle":
      return "Start typing to find your destination."
    case "searching":
      return "Searching…"
    case "failed":
      return search.message
    case "found":
      return NO_DESTINATION_FOUND
  }
}

// What screen readers announce once a search has finished.
function announcement(search: Search): string {
  if (search.status === "failed") return search.message
  if (search.status !== "found") return ""
  return search.cities.length > 0
    ? `${countLabel(search.cities.length, "city", "cities")} found`
    : NO_DESTINATION_FOUND
}
