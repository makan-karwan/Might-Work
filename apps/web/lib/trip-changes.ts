// Let open trip pages pick up other members' changes every 5 seconds (issue #67, US-15, NFR-06).
//
// Every change to a trip writes a change log entry (#66), so a page only has to ask "are there log
// entries newer than the last one I saw?". That is one small indexed query, so checking every
// 5 seconds stays cheap. Only when something changed are the affected lists read again.
//
// Pages call GET /api/trips/<tripId>/changes?after=<cursor> (see app/api/trips), not this module.
//
// Log ids are taken when a row is inserted, not when its transaction commits, so an entry with a
// lower id can become visible after a higher id was already seen. A cursor on its own would skip it
// for good (issue #110). So every check also re-reads the entries from the last
// LATE_COMMIT_WINDOW_MS, and the page sends back the ids it has already handled (`seen`) so only
// entries it has not handled count as changes.

import { listChangeLog, type ChangeLogEntry } from "@/lib/change-log"
import { listExpenses, type Expense } from "@/lib/expenses"
import { listTripInvitations, type TripInvitation } from "@/lib/invitations"
import { listItems, type ItineraryItem } from "@/lib/itinerary"
import { failure, success, unexpectedError, type Result } from "@/lib/result"
import { createClient } from "@/lib/supabase/server"
import { requireTripMember } from "@/lib/trip-access"
import { getTrip, type TripMember } from "@/lib/trips"

// What changed since the page's last check. A list is only present if it changed, and then holds
// the whole current list (so deletions are included); `log` holds only the new entries, newest
// first. Pass `cursor` as `after` and `seen` as `seen` on the next check.
export type TripChanges = {
  cursor: number
  // Ids of the recent log entries that were visible at this check (see the note at the top).
  seen?: number[]
  items?: ItineraryItem[]
  expenses?: Expense[]
  members?: TripMember[]
  invitations?: TripInvitation[]
  log?: ChangeLogEntry[]
}

// Which lists each kind of change log entry affects.
const AFFECTS: Record<string, (keyof Omit<TripChanges, "cursor" | "log">)[]> = {
  item_added: ["items"],
  item_edited: ["items"],
  item_deleted: ["items"],
  expense_recorded: ["expenses"],
  expense_removed: ["expenses"],
  member_invited: ["invitations"],
  member_joined: ["members", "invitations"],
}

// How far back each check re-reads the log. An entry is picked up if its transaction commits
// within this long of starting (its `created_at` is the transaction's start time), less the 5
// seconds between checks and any clock difference between the app and the database.
const LATE_COMMIT_WINDOW_MS = 30_000

// With no `after`, only returns the current cursor: call it once when the page loads. `seen` is the
// `seen` of the previous response; without it, recent entries are reported again.
export async function getTripChanges(
  tripId: string,
  after?: number,
  seen: readonly number[] = []
): Promise<Result<TripChanges>> {
  const supabase = await createClient()
  const access = await requireTripMember(supabase, tripId)
  if (!access.ok) return access

  let query = supabase
    .from("change_log")
    .select("id, action")
    .eq("trip_id", access.data.tripId)
    .order("id", { ascending: false })
  if (after !== undefined) {
    const since = new Date(Date.now() - LATE_COMMIT_WINDOW_MS).toISOString()
    query = query.or(`id.gt.${after},created_at.gte.${since}`)
  } else query = query.limit(1)

  const { data: entries, error } = await query
  if (error) return unexpectedError(error)

  const cursor = Math.max(after ?? 0, entries[0]?.id ?? 0)
  if (after === undefined) return success({ cursor })

  // New to the page: past its cursor, or an older id that only just committed.
  const handled = new Set(seen)
  const fresh = entries.filter((entry) => entry.id > after || !handled.has(entry.id))
  const nextSeen = entries.map((entry) => entry.id)
  if (fresh.length === 0) return success({ cursor, seen: nextSeen })

  const changed = new Set(fresh.flatMap((entry) => AFFECTS[entry.action] ?? []))
  const [items, expenses, trip, invitations, log] = await Promise.all([
    changed.has("items") ? listItems(tripId) : null,
    changed.has("expenses") ? listExpenses(tripId) : null,
    changed.has("members") ? getTrip(tripId) : null,
    changed.has("invitations") ? listTripInvitations(tripId) : null,
    listChangeLog(
      tripId,
      fresh.map((entry) => entry.id)
    ),
  ])

  for (const result of [items, expenses, trip, invitations, log]) {
    if (result && !result.ok) return result
  }

  return success({
    cursor,
    seen: nextSeen,
    ...(items?.ok && { items: items.data }),
    ...(expenses?.ok && { expenses: expenses.data }),
    ...(trip?.ok && { members: trip.data.members }),
    ...(invitations?.ok && { invitations: invitations.data }),
    ...(log.ok && { log: log.data }),
  })
}
