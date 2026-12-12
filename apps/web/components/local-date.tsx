"use client"

import { useSyncExternalStore } from "react"

import { formatInstantDate } from "@/lib/dates"

// Nothing to listen to: the time zone does not change while the page is open.
function subscribe() {
  return () => {}
}

// The day a moment fell on, such as when an invitation was sent, in the person's own time zone.
// The server cannot know that zone, so it writes the UTC day and the browser then shows its own.
export function LocalDate({ value }: { value: string }) {
  const text = useSyncExternalStore(
    subscribe,
    () => formatInstantDate(value),
    () => formatInstantDate(value, "UTC")
  )
  return <time dateTime={value}>{text}</time>
}
