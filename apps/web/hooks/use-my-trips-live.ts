"use client"

import { useEffect, useRef, useState } from "react"

import {
  startMyTripsPoller,
  type LiveConnectionState,
  type MyTripsSnapshot,
} from "@/lib/live-updates"

// Subscribes /trips and /invitations to 5-second background polling without losing page state.
export function useMyTripsLive(
  onSnapshot: (snapshot: MyTripsSnapshot) => void
): { connectionState: LiveConnectionState } {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>({
    status: "live",
  })
  const onSnapshotRef = useRef(onSnapshot)

  useEffect(() => {
    onSnapshotRef.current = onSnapshot
  }, [onSnapshot])

  useEffect(() => {
    return startMyTripsPoller({
      onStateChange: setConnectionState,
      onSnapshot: (snapshot) => {
        onSnapshotRef.current(snapshot)
      },
    })
  }, [])

  return { connectionState }
}
