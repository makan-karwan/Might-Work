"use client"

// Compact live-sync indicator, connection alert and incoming change-log feed (T7, US-15, NFR-06).

import { useState } from "react"
import { CircleAlertIcon, WifiOffIcon, XIcon } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"

import type { ChangeLogEntry } from "@/lib/change-log"
import type { LiveConnectionState } from "@/lib/live-updates"

const COLLAPSED_LOG_COUNT = 3
const SINGLE_UPDATE_COUNT = 1
const DELETED_USER_LABEL = "Deleted user"

type Props = {
  connectionState: LiveConnectionState
  recentLog?: readonly ChangeLogEntry[]
  onClearLog?: () => void
}

// Formats the heading count for incoming live changes.
function formatUpdateHeading(count: number): string {
  return count === SINGLE_UPDATE_COUNT
    ? "1 new update"
    : `${count} new updates`
}

export function LiveActivityBar({
  connectionState,
  recentLog = [],
  onClearLog,
}: Props) {
  const [expanded, setExpanded] = useState(false)
  const visibleEntries = expanded
    ? recentLog
    : recentLog.slice(0, COLLAPSED_LOG_COUNT)
  const hiddenCount = recentLog.length - visibleEntries.length

  return (
    <div className="space-y-3" aria-live="polite">
      {connectionState.status === "stopped" && (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Live updates stopped</AlertTitle>
          <AlertDescription>{connectionState.message}</AlertDescription>
        </Alert>
      )}

      {connectionState.status === "reconnecting" && (
        <Alert>
          <WifiOffIcon />
          <AlertTitle>Reconnecting live updates</AlertTitle>
          <AlertDescription>{connectionState.message}</AlertDescription>
        </Alert>
      )}

      {connectionState.status === "live" && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full bg-emerald-500"
          />
          <span>Live · auto-refreshes every 5s</span>
        </div>
      )}

      {recentLog.length > 0 && (
        <section
          aria-label="Recent trip updates"
          className="space-y-2 border border-border bg-card px-4 py-3 text-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
              {formatUpdateHeading(recentLog.length)}
            </p>
            <div className="flex items-center gap-2">
              {recentLog.length > COLLAPSED_LOG_COUNT && (
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => setExpanded((current) => !current)}
                >
                  {expanded ? "Show fewer" : `Show all (${recentLog.length})`}
                </Button>
              )}
              {onClearLog && (
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    setExpanded(false)
                    onClearLog()
                  }}
                  aria-label="Dismiss recent updates"
                >
                  <XIcon className="size-3.5" aria-hidden />
                  Dismiss
                </Button>
              )}
            </div>
          </div>

          <ul className="space-y-1 text-xs text-muted-foreground">
            {visibleEntries.map((entry) => (
              <li key={entry.id} className="break-words">
                <span className="font-medium text-foreground">
                  {entry.userName ?? DELETED_USER_LABEL}
                </span>{" "}
                {entry.summary}
              </li>
            ))}
            {hiddenCount > 0 && (
              <li className="text-muted-foreground/80">
                +{hiddenCount} earlier{" "}
                {hiddenCount === SINGLE_UPDATE_COUNT ? "update" : "updates"}
              </li>
            )}
          </ul>
        </section>
      )}
    </div>
  )
}
