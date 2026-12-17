"use client"

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react"

import type { ChangeLogEntry } from "@/lib/change-log"
import {
  mergeLiveLog,
  startTripChangesPoller,
  type LiveConnectionState,
} from "@/lib/live-updates"
import type { Result } from "@/lib/result"
import { safeCall } from "@/lib/safe-call"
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
  // Counted so the poller and loadLatest can tell whether something changed while they waited:
  // changes made on this page, and polls that brought changes.
  const localChangesRef = useRef(0)
  const updatesRef = useRef(0)

  // Keep the latest callback and SSR cursor in refs without restarting the 5-second timer.
  useEffect(() => {
    onChangesRef.current = onChanges
    initialCursorRef.current = initialCursor
  }, [onChanges, initialCursor])

  useEffect(() => {
    return startTripChangesPoller({
      tripId,
      initialCursor: initialCursorRef.current,
      localChangeCount: () => localChangesRef.current,
      onStateChange: setConnectionState,
      onChanges: (changes) => {
        // Every change to a trip has a log entry, so without one the lists are still the same.
        if (changes.log && changes.log.length > 0) {
          updatesRef.current += 1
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

  // Shows a change the member made on this page, such as a saved or deleted item. A poll that started
  // before this is then ignored, because it could still hold the old list. `change` can also be a
  // whole list that was loaded while the page showed `shown`: if a poll has replaced `shown` since
  // then, its list stays, because it can be the newer one.
  function applyLocalChange<T>(
    shown: T[],
    setList: Dispatch<SetStateAction<T[]>>,
    change: SetStateAction<T[]>
  ) {
    localChangesRef.current += 1
    setList((current) => {
      if (typeof change === "function") return change(current)
      return current === shown ? change : current
    })
  }

  // Loads a list outside the polls, for example after inviting someone. If a poll brought changes
  // in the meantime, its list can be the newer one, so this loads again. The caller must show the
  // result right away: polls that started before it are then ignored, as in applyLocalChange.
  async function loadLatest<T>(
    load: () => Promise<Result<T>>
  ): Promise<Result<T>> {
    const updatesBefore = updatesRef.current
    const result = await safeCall(load)
    if (!result.ok) return result
    if (updatesRef.current !== updatesBefore) return loadLatest(load)

    localChangesRef.current += 1
    return result
  }

  return {
    connectionState,
    recentLog,
    clearRecentLog,
    applyLocalChange,
    loadLatest,
  }
}
