// Who a change log entry says made the change, the same on the Activity page and in the live
// activity bar. Both print the name first and then the summary: "Carol left the trip".

import type { ChangeLogEntry } from "@/lib/change-log"
import { DELETED_USER_LABEL } from "@/lib/itinerary-export"

// The database stores this instead of the name once the account is deleted (delete_account()). It is
// written for the middle of a sentence ("invited a former member"), but here it starts one.
const ERASED_NAME = "a former member"
const ERASED_NAME_LABEL = "A former member"

// The name to print before the entry's summary. Members cannot read the profile of someone who has
// left, so "left the trip" falls back to the name stored with the entry.
export function entryPersonName(
  entry: Pick<ChangeLogEntry, "action" | "itemTitle" | "userName">
): string {
  if (entry.userName !== null) return entry.userName
  if (entry.action !== "member_left") return DELETED_USER_LABEL
  return entry.itemTitle === ERASED_NAME ? ERASED_NAME_LABEL : entry.itemTitle
}
