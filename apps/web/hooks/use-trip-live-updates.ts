"use client"

import { useEffect, useRef, useState } from "react"

import type { ChangeLogEntry } from "@/lib/change-log"
import {
  mergeLiveLog,
  startTripChangesPoller,
  type LiveConnectionState,
} from "@/lib/live-updates"
import type { TripChanges } from "@/lib/trip-changes"

type UseTripLiveUpdatesOptions = {
  tripId: string
  initialCursor?: number
  onChanges: (changes: TripChanges) => void
}

// Subscribes an open trip page to 5-second incremental updates and tracks recent change-log entries.
export function useTripLiveUpdates({
  tripId,
  initialCursor,
  onChanges,
}: UseTripLiveUpdatesOptions) {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>({
    status: "live",
  })
  const [recentLog, setRecentLog] = useState<ChangeLogEntry[]>([])
  const onChangesRef = useRef(onChanges)
  const initialCursorRef = useRef(initialCursor)

  // Keep the latest callback and SSR cursor in refs without restarting the 5-second timer.
  useEffect(() => {
    onChangesRef.current = onChanges
    initialCursorRef.current = initialCursor
  }, [onChanges, initialCursor])

  useEffect(() => {
    return startTripChangesPoller({
      tripId,
      initialCursor: initialCursorRef.current,
      onStateChange: setConnectionState,
      onChanges: (changes) => {
        if (changes.log && changes.log.length > 0) {
          setRecentLog((current) => mergeLiveLog(current, changes.log))
        }
        onChangesRef.current(changes)
      },
    })
  }, [tripId])

  // Clears the visible list of incoming change-log notices while keeping the poller active.
  function clearRecentLog() {
    setRecentLog([])
  }

  return { connectionState, recentLog, clearRecentLog }
}
