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
  MAX_LIST_LOADS,
  mergeLiveLog,
  startTripChangesPoller,
  type LiveConnectionState,
} from "@/lib/live-updates"
import { failure, SOMETHING_WENT_WRONG, type Result } from "@/lib/result"
import { safeCall } from "@/lib/safe-call"
import type { TripChanges } from "@/lib/trip-changes"

type UseTripLiveUpdatesOptions = {
  tripId: string
  initialCursor?: number
  onChanges: (changes: TripChanges) => void
}

// What a poll brings when it changed. Every change to a trip is in the log.
type PolledList = "items" | "expenses" | "members" | "invitations" | "log"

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
  // So the poller and loadLatest can tell what happened while they waited: how many changes were
  // made on this page, the last version of each list that a poll brought, and whether the page is
  // still open.
  const localChangesRef = useRef(0)
  const polledListsRef = useRef<Partial<TripChanges>>({})
  const isMountedRef = useRef(false)

  // Keep the latest callback and SSR cursor in refs without restarting the 5-second timer.
  useEffect(() => {
    onChangesRef.current = onChanges
    initialCursorRef.current = initialCursor
  }, [onChanges, initialCursor])

  useEffect(() => {
    // Set here and not only once, because strict mode runs this, its cleanup and this again.
    isMountedRef.current = true
    const stopPoller = startTripChangesPoller({
      tripId,
      initialCursor: initialCursorRef.current,
      localChangeCount: () => localChangesRef.current,
      onStateChange: setConnectionState,
      onChanges: (changes) => {
        polledListsRef.current = { ...polledListsRef.current, ...changes }
        if (changes.log && changes.log.length > 0) {
          setRecentLog((current) => mergeLiveLog(current, changes.log))
        }
        onChangesRef.current(changes)
      },
    })
    return () => {
      isMountedRef.current = false
      stopPoller()
    }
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

  // Loads a list outside the polls, for example after inviting someone. `list` says which one. If a
  // poll brought that list in the meantime (any change, without `list`), or the member changed
  // something, the page can have a newer list, so this loads again. After MAX_LIST_LOADS, or when
  // the page is closed, it gives back a failure: the page keeps what it has, and the next polls bring
  // what that lacks. The caller must show a loaded list right away: polls that started before it are
  // then ignored, as in applyLocalChange.
  async function loadLatest<T>(
    load: () => Promise<Result<T>>,
    list: PolledList = "log"
  ): Promise<Result<T>> {
    for (
      let loads = 0;
      loads < MAX_LIST_LOADS && isMountedRef.current;
      loads += 1
    ) {
      const polledBefore = polledListsRef.current[list]
      const localChangesBefore = localChangesRef.current
      const result = await safeCall(load)
      if (!result.ok) return result
      if (
        polledListsRef.current[list] === polledBefore &&
        localChangesRef.current === localChangesBefore
      ) {
        localChangesRef.current += 1
        return result
      }
    }
    return failure(SOMETHING_WENT_WRONG)
  }

  return {
    connectionState,
    recentLog,
    clearRecentLog,
    applyLocalChange,
    loadLatest,
  }
}
