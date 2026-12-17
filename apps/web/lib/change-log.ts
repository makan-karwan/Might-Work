"use server"

// The change log for each trip (issue #66, US-16): who changed what and when, for the Activity tab.
// The database writes an entry for every change, so pages only ever read it.

import { failure, success, unexpectedError, type Result } from "@/lib/result"
import { createClient } from "@/lib/supabase/server"
import { requireTripMember } from "@/lib/trip-access"

export type ChangeLogAction =
  | "trip_created"
  | "trip_edited"
  | "member_invited"
  | "invitation_withdrawn"
  | "member_joined"
  | "member_left"
  | "item_added"
  | "item_edited"
  | "item_deleted"
  | "expense_recorded"
  | "expense_removed"

export type ChangeLogEntry = {
  id: number
  action: ChangeLogAction
  // What changed, written to follow the person's name: "added Museum", "invited sam@example.com".
  summary: string
  // The item, expense, invitation or member the entry is about (it may since have been deleted).
  itemId: string | null
  // Who made the change, or null if their account has since been deleted.
  userName: string | null
  createdAt: string
}

const ENTRY_COLUMNS = "id, action, summary, item_id, created_at, user:profiles(name)"

// The trip's change log, newest first. Shows "Trip not found" for a trip the user is not on.
// Pass `afterId` to get only the entries newer than the entry with that id.
export async function listChangeLog(
  tripId: string,
  afterId?: number
): Promise<Result<ChangeLogEntry[]>> {
  const supabase = await createClient()
  const access = await requireTripMember(supabase, tripId)
  if (!access.ok) return access

  let query = supabase.from("change_log").select(ENTRY_COLUMNS).eq("trip_id", access.data.tripId)
  if (afterId !== undefined) query = query.gt("id", afterId)

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })

  if (error) return unexpectedError(error)
  return success(data.map(toEntry))
}

type EntryRow = {
  id: number
  action: string
  summary: string
  item_id: string | null
  created_at: string
  user: { name: string } | null
}

function toEntry(row: EntryRow): ChangeLogEntry {
  return {
    id: row.id,
    action: row.action as ChangeLogAction,
    summary: row.summary,
    itemId: row.item_id,
    userName: row.user?.name ?? null,
    createdAt: row.created_at,
  }
}
