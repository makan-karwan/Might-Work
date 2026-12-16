import type { Metadata } from "next"

import { MyTripsLive } from "@/components/trips/my-trips-live"
import { listMyInvitations } from "@/lib/invitations"
import { MY_TRIPS_PATH } from "@/lib/paths"
import { requireUser } from "@/lib/session"
import { listMyTrips } from "@/lib/trips"

export const metadata: Metadata = { title: "My trips" }

// My trips (US-08): every trip the user belongs to, with its destination, dates and status, and
// any invitations waiting for them (US-07). The database only returns the user's own trips (NFR-03).
export default async function MyTripsPage() {
  await requireUser(MY_TRIPS_PATH)
  const [trips, invitations] = await Promise.all([
    listMyTrips(),
    listMyInvitations(),
  ])

  return <MyTripsLive initialTrips={trips} initialInvitations={invitations} />
}
