import { NextResponse } from "next/server"

import { listMyInvitations } from "@/lib/invitations"
import { NOT_LOGGED_IN } from "@/lib/result"
import { listMyTrips } from "@/lib/trips"

const HTTP_UNAUTHORIZED = 401
const HTTP_ERROR = 500

// GET /api/my-trips: returns the logged-in user's trips and pending invitations so /trips and
// /invitations can refresh every 5 seconds without blocking Server Actions (T7, US-15).
export async function GET() {
  const [trips, invitations] = await Promise.all([
    listMyTrips(),
    listMyInvitations(),
  ])

  if (!trips.ok) {
    const status =
      trips.error === NOT_LOGGED_IN ? HTTP_UNAUTHORIZED : HTTP_ERROR
    return NextResponse.json({ error: trips.error }, { status })
  }

  if (!invitations.ok) {
    const status =
      invitations.error === NOT_LOGGED_IN ? HTTP_UNAUTHORIZED : HTTP_ERROR
    return NextResponse.json({ error: invitations.error }, { status })
  }

  return NextResponse.json(
    { trips: trips.data, invitations: invitations.data },
    { headers: { "Cache-Control": "no-store" } }
  )
}
