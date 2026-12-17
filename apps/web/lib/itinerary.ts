"use server"

// Add, edit, delete and list a trip's itinerary items (issue #64, US-09 to US-14).
// Any member can change any item. Overlapping items are allowed (the page warns, US-13), and every
// change is recorded in the change log by the database.

import {
  cleanText,
  failure,
  success,
  unexpectedError,
  type Result,
} from "@/lib/result"
import { createClient } from "@/lib/supabase/server"
import { isId, requireTripMember } from "@/lib/trip-access"
import { INVALID_LINK, isWebLink } from "@/lib/web-link"

export type ItemKind = "transport" | "lodging" | "activity"
export type TransportMode =
  "flight" | "train" | "bus" | "car" | "taxi" | "ferry" | "walk"

const KINDS: readonly ItemKind[] = ["transport", "lodging", "activity"]
const TRANSPORT_MODES: readonly TransportMode[] = [
  "flight",
  "train",
  "bus",
  "car",
  "taxi",
  "ferry",
  "walk",
]

export type ItemInput = {
  kind: ItemKind
  title: string
  date: string // YYYY-MM-DD, within the trip's dates
  startTime: string // HH:MM
  endTime: string // HH:MM, after startTime
  location?: string
  note?: string
  url?: string // http(s) link
  // Transport items only:
  transportMode?: TransportMode
  from?: string
  to?: string
  // Lodging items only:
  checkOutDate?: string // YYYY-MM-DD, from `date` to the end of the trip
}

export type ItineraryItem = {
  id: string
  tripId: string
  kind: ItemKind
  title: string
  date: string
  startTime: string // HH:MM
  endTime: string // HH:MM
  location: string | null
  note: string | null
  url: string | null
  transportMode: TransportMode | null
  from: string | null
  to: string | null
  checkOutDate: string | null // null for lodging saved before check-out dates existed
  addedBy: { id: string; name: string } | null
  createdAt: string
  updatedAt: string
}

const ITEM_NOT_FOUND = "Item not found"
const ITEM_CHANGED =
  "Another member just changed this item. Save again to see their changes."
const ITEM_COLUMNS = "*, creator:profiles(id, name)"
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
const MAX_TITLE_LENGTH = 200
const MAX_TEXT_LENGTH = 200
const MAX_NOTE_LENGTH = 2000
const MAX_URL_LENGTH = 2048

// US-09: add an item to the trip.
export async function addItem(
  tripId: string,
  input: ItemInput
): Promise<Result<ItineraryItem>> {
  const values = validate(input)
  if (!values.ok) return values

  const supabase = await createClient()
  const access = await requireTripMember(supabase, tripId)
  if (!access.ok) return access

  const { data, error } = await supabase
    .from("itinerary_items")
    .insert({ ...values.data, trip_id: access.data.tripId })
    .select(ITEM_COLUMNS)
    .single()

  return error ? explain(error) : success(toItem(data))
}

// US-10: change an item's details (all fields are replaced with `input`). `version` is the item's
// `updatedAt` as the member last saw it. If someone has changed the item since, nothing is saved, so
// their changes, such as a new note or link, are never overwritten unseen.
export async function updateItem(
  itemId: string,
  input: ItemInput,
  version: string
): Promise<Result<ItineraryItem>> {
  if (!isId(itemId)) return failure(ITEM_NOT_FOUND)
  const values = validate(input)
  if (!values.ok) return values

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("itinerary_items")
    .update(values.data)
    .eq("id", itemId)
    .eq("updated_at", version)
    .select(ITEM_COLUMNS)
    .maybeSingle()

  if (error) return explain(error)
  if (data) return success(toItem(data))

  // Nothing was saved: either the item is gone, or it is not the version the member was editing.
  const { data: current } = await supabase
    .from("itinerary_items")
    .select("id")
    .eq("id", itemId)
    .maybeSingle()
  return failure(current ? ITEM_CHANGED : ITEM_NOT_FOUND)
}

// US-11: delete an item.
export async function deleteItem(itemId: string): Promise<Result> {
  if (!isId(itemId)) return failure(ITEM_NOT_FOUND)

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("itinerary_items")
    .delete()
    .eq("id", itemId)
    .select("id")
    .maybeSingle()

  if (error) return unexpectedError(error)
  return data ? success(null) : failure(ITEM_NOT_FOUND)
}

// US-12: all of the trip's items, sorted by date and start time.
export async function listItems(
  tripId: string
): Promise<Result<ItineraryItem[]>> {
  const supabase = await createClient()
  const access = await requireTripMember(supabase, tripId)
  if (!access.ok) return access

  const { data, error } = await supabase
    .from("itinerary_items")
    .select(ITEM_COLUMNS)
    .eq("trip_id", access.data.tripId)
    .order("item_date", { ascending: true })
    .order("start_time", { ascending: true })

  if (error) return unexpectedError(error)
  return success(data.map(toItem))
}

type ItemValues = {
  kind: ItemKind
  title: string
  item_date: string
  start_time: string
  end_time: string
  location: string | null
  note: string | null
  url: string | null
  transport_mode: TransportMode | null
  depart_from: string | null
  arrive_at: string | null
  check_out_date: string | null
}

// Checks the form input (server functions can be called with anything) and turns it into columns.
function validate(input: ItemInput): Result<ItemValues> {
  const kind = input?.kind
  if (!KINDS.includes(kind))
    return failure("Choose transport, lodging or activity.")

  const title = cleanText(input.title)
  if (!title || title.length > MAX_TITLE_LENGTH) {
    return failure(`Enter a title (up to ${MAX_TITLE_LENGTH} characters).`)
  }
  if (!DATE_PATTERN.test(String(input.date))) return failure("Choose a date.")
  if (
    !TIME_PATTERN.test(String(input.startTime)) ||
    !TIME_PATTERN.test(String(input.endTime))
  ) {
    return failure("Choose a start time and an end time.")
  }
  if (input.endTime <= input.startTime)
    return failure("The end time must be after the start time.")

  const location = cleanText(input.location)
  const note = cleanText(input.note)
  if ((location?.length ?? 0) > MAX_TEXT_LENGTH)
    return failure("The location is too long.")
  if ((note?.length ?? 0) > MAX_NOTE_LENGTH)
    return failure("The note is too long.")

  const url = cleanText(input.url)
  if (url && !isWebLink(url)) return failure(INVALID_LINK)
  if ((url?.length ?? 0) > MAX_URL_LENGTH)
    return failure("The web link is too long.")

  let transport = {
    transport_mode: null,
    depart_from: null,
    arrive_at: null,
  } as Pick<ItemValues, "transport_mode" | "depart_from" | "arrive_at">
  if (kind === "transport") {
    const mode = input.transportMode as TransportMode
    if (!TRANSPORT_MODES.includes(mode))
      return failure("Choose the form of transport.")
    const from = cleanText(input.from)
    const to = cleanText(input.to)
    if (
      !from ||
      !to ||
      from.length > MAX_TEXT_LENGTH ||
      to.length > MAX_TEXT_LENGTH
    ) {
      return failure(
        "Enter where you are leaving from and where you are going."
      )
    }
    transport = { transport_mode: mode, depart_from: from, arrive_at: to }
  }

  const checkOutDate = kind === "lodging" ? String(input.checkOutDate) : null
  if (checkOutDate !== null && !DATE_PATTERN.test(checkOutDate)) {
    return failure("Choose a check-out date.")
  }
  if (checkOutDate !== null && checkOutDate < input.date) {
    return failure("The check-out date cannot be before the check-in date.")
  }

  return success({
    kind,
    title,
    item_date: input.date,
    start_time: input.startTime,
    end_time: input.endTime,
    location,
    note,
    url,
    ...transport,
    check_out_date: checkOutDate,
  })
}

// A refused change means the item is not on one of the user's trips. The database's own
// "The date must be within the trip dates (...)", and the same for the check-out date, are shown as
// they are; anything else is unexpected.
function explain<T>(error: { code?: string; message: string }): Result<T> {
  if (error.code === "42501") return failure(ITEM_NOT_FOUND)
  if (error.code === "23514" && error.message.startsWith("The "))
    return failure(error.message)
  return unexpectedError(error)
}

type ItemRow = {
  id: string
  trip_id: string
  kind: string
  title: string
  item_date: string
  start_time: string
  end_time: string
  location: string | null
  note: string | null
  url: string | null
  transport_mode: string | null
  depart_from: string | null
  arrive_at: string | null
  check_out_date: string | null
  created_at: string
  updated_at: string
  creator: { id: string; name: string } | null
}

function toItem(row: ItemRow): ItineraryItem {
  return {
    id: row.id,
    tripId: row.trip_id,
    kind: row.kind as ItemKind,
    title: row.title,
    date: row.item_date,
    // The database returns HH:MM:SS.
    startTime: row.start_time.slice(0, 5),
    endTime: row.end_time.slice(0, 5),
    location: row.location,
    note: row.note,
    url: row.url,
    transportMode: row.transport_mode as TransportMode | null,
    from: row.depart_from,
    to: row.arrive_at,
    checkOutDate: row.check_out_date,
    addedBy: row.creator,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
