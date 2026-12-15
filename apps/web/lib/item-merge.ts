// Two members editing the same itinerary item at once (US-10, US-14): keeps both members' changes
// instead of letting the last one to save overwrite the other.

import type { ItemDraft } from "@/lib/itinerary-view"

// The form's fields, as the form names them.
const FIELD_LABELS: Record<keyof ItemDraft, string> = {
  kind: "Category",
  title: "Title",
  date: "Date",
  startTime: "Start time",
  endTime: "End time",
  location: "Location",
  note: "Note",
  url: "Web link",
  transportMode: "Transport mode",
  from: "From",
  to: "To",
  checkOutDate: "Check-out date",
}

// A field both members changed, with the other member's value ("" when they cleared it).
export type FieldClash = { label: string; theirs: string }

// Combines `mine`, what is in the form now, with `theirs`, what another member has saved since the
// form was `opened`. A field only one of them changed keeps that change. Where both changed the same
// field mine is kept, and it is listed so the member can see what the other one wrote.
export function mergeDrafts(
  opened: ItemDraft,
  mine: ItemDraft,
  theirs: ItemDraft
): { draft: ItemDraft; clashes: FieldClash[] } {
  const fields = Object.keys(FIELD_LABELS) as (keyof ItemDraft)[]
  const changedByMe = fields.filter((field) => mine[field] !== opened[field])
  const changedByBoth = changedByMe.filter(
    (field) => theirs[field] !== opened[field] && theirs[field] !== mine[field]
  )

  return {
    draft: {
      ...theirs,
      ...Object.fromEntries(changedByMe.map((field) => [field, mine[field]])),
    },
    clashes: changedByBoth.map((field) => ({
      label: FIELD_LABELS[field],
      theirs: theirs[field],
    })),
  }
}
