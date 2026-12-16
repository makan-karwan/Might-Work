import { notFound } from "next/navigation"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"

import { BackLink } from "@/components/back-link"
import { TripNav } from "@/components/trip/trip-nav"
import { listChangeLog } from "@/lib/change-log"
import { activityPath, MY_TRIPS_PATH } from "@/lib/paths"
import { requireUser } from "@/lib/session"
import { TRIP_NOT_FOUND } from "@/lib/trip-access"

import { ActivityLive } from "./activity-live"

export const metadata = { title: "Activity" }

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
      ) : (
        <ActivityLive tripId={tripId} initialEntries={result.data} />
      )}
    </div>
  )
}
