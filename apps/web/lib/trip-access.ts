// Only trip members can access a trip's data (issue #60, NFR-03).
//
// The database enforces this with row level security on every trip table, so a request for a trip
// the user is not on simply finds nothing. These helpers turn that into one clear answer for every
// trip feature: "Trip not found", whether the trip does not exist or belongs to another group.

import {
  failure,
  NOT_LOGGED_IN,
  success,
  unexpectedError,
  type Result,
} from "@/lib/result"
import type { createClient } from "@/lib/supabase/server"

type Supabase = Awaited<ReturnType<typeof createClient>>

export const TRIP_NOT_FOUND = "Trip not found"

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// True if `value` looks like a trip (or item, expense, invitation) id.
export function isId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value)
}

// The logged-in user's id, or null for a visitor.
export async function getUserId(supabase: Supabase): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user?.id ?? null
}

// Succeeds with the user's id only if they are logged in and a member of the trip.
export async function requireTripMember(
  supabase: Supabase,
  tripId: unknown
): Promise<Result<{ userId: string; tripId: string }>> {
  const userId = await getUserId(supabase)
  if (!userId) return failure(NOT_LOGGED_IN)
  if (!isId(tripId)) return failure(TRIP_NOT_FOUND)

  const isMember = await isTripMember(supabase, userId, tripId)
  if (!isMember.ok) return isMember
  return isMember.data ? success({ userId, tripId }) : failure(TRIP_NOT_FOUND)
}

// Whether the logged-in user is on the trip. Anything that is not a trip id counts as "no".
export async function isTripMember(
  supabase: Supabase,
  userId: string,
  tripId: string
): Promise<Result<boolean>> {
  if (!isId(tripId)) return success(false)

  const { data, error } = await supabase
    .from("trip_members")
    .select("user_id")
    .eq("trip_id", tripId)
    .eq("user_id", userId)
    .maybeSingle()

  return error ? unexpectedError(error) : success(data !== null)
}
