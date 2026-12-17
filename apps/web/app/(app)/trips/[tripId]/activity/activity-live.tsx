"use client"

// Live-updating trip activity feed: prepends new change-log entries every 5 seconds (T7, US-15, US-16).

import { useState } from "react"

import { LiveActivityBar } from "@/components/trip/live-activity-bar"
import { useTripLiveUpdates } from "@/hooks/use-trip-live-updates"
import type { ChangeLogEntry } from "@/lib/change-log"
import { entryPersonName } from "@/lib/change-log-display"
import { mergeLiveLog } from "@/lib/live-updates"

// Show the same labelled time zone to everyone on the trip.
const ACTIVITY_TIME = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
})

const INITIAL_EMPTY_CURSOR = 0

type Props = {
  tripId: string
  initialEntries: ChangeLogEntry[]
}

// Derives the starting change-log cursor from the initial server-rendered entries.
function deriveInitialCursor(entries: readonly ChangeLogEntry[]): number {
  return entries.reduce(
    (maxId, entry) => Math.max(maxId, entry.id),
    INITIAL_EMPTY_CURSOR
  )
}

export function ActivityLive({ tripId, initialEntries }: Props) {
  const [entries, setEntries] = useState(initialEntries)
  const { connectionState } = useTripLiveUpdates({
    tripId,
    initialCursor: deriveInitialCursor(initialEntries),
    onChanges: (changes) => {
      if (!changes.log || changes.log.length === 0) return
      setEntries((current) =>
        mergeLiveLog(current, changes.log, Number.POSITIVE_INFINITY)
      )
    },
  })

  return (
    <>
      <LiveActivityBar connectionState={connectionState} />
      {entries.length === 0 ? (
        <p className="border bg-card p-6 text-sm text-muted-foreground">
          No activity yet. Changes to this trip will appear here.
        </p>
      ) : (
        <ol className="divide-y border bg-card shadow-sm">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-col gap-1 p-4 sm:flex-row sm:justify-between sm:gap-6 sm:px-6"
            >
              <p className="text-sm wrap-anywhere">
                <strong className="font-semibold">
                  {entryPersonName(entry)}
                </strong>{" "}
                {entry.summary}
              </p>
              <time
                dateTime={entry.createdAt}
                className="shrink-0 text-xs text-muted-foreground"
              >
                {ACTIVITY_TIME.format(new Date(entry.createdAt))} UTC
              </time>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}
