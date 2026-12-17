"use server"

// The change log for each trip (issue #66, US-16): who changed what and when, for the Activity tab.
// The database writes an entry for every change, so pages only ever read it.

import { success, unexpectedError, type Result } from "@/lib/result"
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
  // The title stored with the entry, such as "Museum" or the invited email. "joined the trip" and
  // "left the trip" store that person's name, which delete_account() replaces with "a former member".
  itemTitle: string
  // Who made the change, or null if the reader cannot see their profile: their account has since been
  // deleted, or they left and share no other trip with the reader. entryPersonName says what to show.
  userName: string | null
  createdAt: string
}

const ENTRY_COLUMNS =
  "id, action, summary, item_id, item_title, created_at, user:profiles(name)"

// The trip's change log, newest first. Shows "Trip not found" for a trip the user is not on.
// Pass `ids` to get only the entries with those ids.
export async function listChangeLog(
  tripId: string,
  ids?: readonly number[]
): Promise<Result<ChangeLogEntry[]>> {
  const supabase = await createClient()
  const access = await requireTripMember(supabase, tripId)
  if (!access.ok) return access

  let query = supabase
    .from("change_log")
    .select(ENTRY_COLUMNS)
    .eq("trip_id", access.data.tripId)
  if (ids !== undefined) query = query.in("id", [...ids])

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
  item_title: string
  created_at: string
  user: { name: string } | null
}

function toEntry(row: EntryRow): ChangeLogEntry {
  return {
    id: row.id,
    action: row.action as ChangeLogAction,
    summary: row.summary,
    itemId: row.item_id,
    itemTitle: row.item_title,
    userName: row.user?.name ?? null,
    createdAt: row.created_at,
  }
}
