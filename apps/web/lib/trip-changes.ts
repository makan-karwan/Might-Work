// Let open trip pages pick up other members' changes every 5 seconds (issue #67, US-15, NFR-06).
//
// Every change to a trip writes a change log entry (#66), so a page only has to ask "are there log
// entries newer than the last one I saw?". That is one small indexed query, so checking every
// 5 seconds stays cheap. Only when something changed are the affected lists read again.
//
// Pages call GET /api/trips/<tripId>/changes?after=<cursor> (see app/api/trips), not this module.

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
// first. Pass `cursor` as `after` on the next check.
export type TripChanges = {
  cursor: number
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
  // A member who left no longer appears in the list or among the payers of expenses.
  member_left: ["members", "expenses"],
  invitation_withdrawn: ["invitations"],
}

// With no `after`, only returns the current cursor: call it once when the page loads.
export async function getTripChanges(tripId: string, after?: number): Promise<Result<TripChanges>> {
  const supabase = await createClient()
  const access = await requireTripMember(supabase, tripId)
  if (!access.ok) return access

  let query = supabase
    .from("change_log")
    .select("id, action")
    .eq("trip_id", access.data.tripId)
    .order("id", { ascending: false })
  if (after !== undefined) query = query.gt("id", after)
  else query = query.limit(1)

  const { data: entries, error } = await query
  if (error) return unexpectedError(error)

  const cursor = entries[0]?.id ?? after ?? 0
  if (after === undefined || entries.length === 0) return success({ cursor })

  const changed = new Set(entries.flatMap((entry) => AFFECTS[entry.action] ?? []))
  const [items, expenses, trip, invitations, log] = await Promise.all([
    changed.has("items") ? listItems(tripId) : null,
    changed.has("expenses") ? listExpenses(tripId) : null,
    changed.has("members") ? getTrip(tripId) : null,
    changed.has("invitations") ? listTripInvitations(tripId) : null,
    listChangeLog(tripId, after),
  ])

  for (const result of [items, expenses, trip, invitations, log]) {
    if (result && !result.ok) return result
  }

  return success({
    cursor,
    ...(items?.ok && { items: items.data }),
    ...(expenses?.ok && { expenses: expenses.data }),
    ...(trip?.ok && { members: trip.data.members }),
    ...(invitations?.ok && { invitations: invitations.data }),
    ...(log.ok && { log: log.data }),
  })
}
