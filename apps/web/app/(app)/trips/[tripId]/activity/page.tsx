import { notFound } from "next/navigation"

import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert"

import { BackLink } from "@/components/back-link"
import { TripNav } from "@/components/trip/trip-nav"
import { listChangeLog } from "@/lib/change-log"
import { activityPath, MY_TRIPS_PATH } from "@/lib/paths"
import { requireUser } from "@/lib/session"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"

export const metadata = { title: "Activity" }

// Show the same labelled time zone to everyone on the trip.
const ACTIVITY_TIME = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
})

type Props = {
  params: Promise<{ tripId: string }>
}

// The change log checks membership and returns the newest entries first.
export default async function ActivityPage({ params }: Props) {
  const { tripId } = await params
  await requireUser(activityPath(tripId))
  const result = await listChangeLog(tripId)
  if (!result.ok && result.error === TRIP_NOT_FOUND) notFound()

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <TripNav />
      <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
      {!result.ok ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load activity</AlertTitle>
          <AlertDescription>{result.error}</AlertDescription>
        </Alert>
      ) : result.data.length === 0 ? (
        <p className="border bg-card p-6 text-sm text-muted-foreground">
          No activity yet. Changes to this trip will appear here.
        </p>
      ) : (
        <ol className="divide-y border bg-card shadow-sm">
          {result.data.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-col gap-1 p-4 sm:flex-row sm:justify-between sm:gap-6 sm:px-6"
            >
              <p className="text-sm wrap-anywhere">
                <strong className="font-semibold">{entry.userName ?? "Deleted user"}</strong>{" "}
                {entry.summary}
              </p>
              <time dateTime={entry.createdAt} className="shrink-0 text-xs text-muted-foreground">
                {ACTIVITY_TIME.format(new Date(entry.createdAt))} UTC
              </time>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
