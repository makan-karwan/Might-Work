"use server"

// Create trips and list my trips (issue #61, US-05, US-08).

import { after } from "next/server"

import { addCityPhoto } from "@/lib/city-photos"
import {
  cleanText,
  failure,
  NOT_LOGGED_IN,
  success,
  unexpectedError,
  type Result,
} from "@/lib/result"
import { createClient } from "@/lib/supabase/server"
import { getUserId, isId, TRIP_NOT_FOUND } from "@/lib/trip-access"

export type TripStatus =
  "draft" | "inviting" | "planning" | "ongoing" | "completed"

export type TripSummary = {
  id: string
  title: string | null
  city: string
  country: string
  // The city's photo (issue #56), and the credit to show with it: "Jane Doe, CC BY-SA 4.0",
  // linking to imageSourceUrl. All three are null while the city has no photo.
  imageUrl: string | null
  imageCredit: string | null
  imageSourceUrl: string | null
  startDate: string
  endDate: string
  status: TripStatus
  organizerId: string | null
  memberCount: number
  itemCount: number
}

export type TripMember = {
  id: string
  name: string
  email: string
  role: "organizer" | "member"
  joinedAt: string
}

export type TripDetails = TripSummary & { members: TripMember[] }

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const OVERVIEW_COLUMNS =
  "id, title, destination_id, city, country, image_url, image_credit, image_source_url, start_date, end_date, status, organizer_id, member_count, item_count"
const DELETE_ONLY_ORGANIZER = "Only the trip organizer can delete this trip."
const LEAVE_NOT_FOR_ORGANIZER =
  "The trip organizer cannot leave the trip. Delete the trip instead."
const MIGRATION_REQUIRED_ERROR =
  "This action requires pushing the latest database migration to Supabase."

// US-05: create a trip to a destination picked from the city search (see searchCities).
// The creator becomes the organizer and first member. Returns the new trip's id.
export async function createTrip(input: {
  destinationId: number
  startDate: string
  endDate: string
  title?: string
}): Promise<Result<{ id: string }>> {
  const destinationId = input?.destinationId
  if (!Number.isInteger(destinationId) || destinationId <= 0) {
    return failure("Choose a destination from the list.")
  }
  if (
    !DATE_PATTERN.test(String(input.startDate)) ||
    !DATE_PATTERN.test(String(input.endDate))
  ) {
    return failure("Choose a start date and an end date.")
  }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("create_trip", {
    p_destination_id: destinationId,
    p_start_date: input.startDate,
    p_end_date: input.endDate,
    p_title: cleanText(input.title) ?? undefined,
  })

  if (error) {
    switch (error.code) {
      case "42501":
        return failure(NOT_LOGGED_IN)
      case "23503":
        return failure("Choose a destination from the list.")
      case "23514":
        // Our own messages about the dates, or the 100-character title limit.
        return failure(
          error.message.startsWith("The ")
            ? error.message
            : "The title can be at most 100 characters."
        )
      default:
        return unexpectedError(error)
    }
  }
  // The first trip to a city finds its photo, after the response so creating the trip stays fast.
  after(() => addCityPhoto(destinationId))
  return success({ id: data })
}

// US-08: every trip the logged-in user belongs to, soonest first.
export async function listMyTrips(): Promise<Result<TripSummary[]>> {
  const supabase = await createClient()
  if (!(await getUserId(supabase))) return failure(NOT_LOGGED_IN)

  const { data, error } = await supabase
    .from("trip_overview")
    .select(OVERVIEW_COLUMNS)
    .order("start_date", { ascending: true })

  if (error) return unexpectedError(error)
  addMissingPhotos(data)
  return success(data.map(toSummary))
}

// One trip with its members (name and email of each). "Trip not found" if the user is not on it.
export async function getTrip(tripId: string): Promise<Result<TripDetails>> {
  const supabase = await createClient()
  if (!(await getUserId(supabase))) return failure(NOT_LOGGED_IN)
  if (!isId(tripId)) return failure(TRIP_NOT_FOUND)

  const [trip, members] = await Promise.all([
    supabase
      .from("trip_overview")
      .select(OVERVIEW_COLUMNS)
      .eq("id", tripId)
      .maybeSingle(),
    supabase
      .from("trip_members")
      .select("role, joined_at, profile:profiles(id, name, email)")
      .eq("trip_id", tripId)
      .order("joined_at", { ascending: true }),
  ])

  if (trip.error) return unexpectedError(trip.error)
  if (members.error) return unexpectedError(members.error)
  if (!trip.data) return failure(TRIP_NOT_FOUND)

  addMissingPhotos([trip.data])
  return success({
    ...toSummary(trip.data),
    members: members.data.map(toMember),
  })
}

// Translates delete_trip and leave_trip database errors into user-facing messages. Any other
// error is logged and shown as a general message.
function explainMembershipError(
  error: { code?: string; message: string },
  forbiddenMessage: string
): Result {
  switch (error.code) {
    case "P0002":
      return failure(TRIP_NOT_FOUND)
    case "42501":
      return failure(
        error.message === "Not logged in" ? NOT_LOGGED_IN : forbiddenMessage
      )
    case "PGRST202":
      return failure(MIGRATION_REQUIRED_ERROR)
    default:
      return unexpectedError(error)
  }
}

// Deletes a trip and all of its data. Only the trip organizer is allowed to delete it.
export async function deleteTrip(tripId: string): Promise<Result> {
  if (!isId(tripId)) return failure(TRIP_NOT_FOUND)

  const supabase = await createClient()
  const { error } = await supabase.rpc("delete_trip", { p_trip_id: tripId })
  if (error) return explainMembershipError(error, DELETE_ONLY_ORGANIZER)

  return success(null)
}

// Removes the logged-in member from a trip. Organizers must delete the trip instead.
export async function leaveTrip(tripId: string): Promise<Result> {
  if (!isId(tripId)) return failure(TRIP_NOT_FOUND)

  const supabase = await createClient()
  const { error } = await supabase.rpc("leave_trip", { p_trip_id: tripId })
  if (error) return explainMembershipError(error, LEAVE_NOT_FOR_ORGANIZER)

  return success(null)
}

// Trips to cities that have no photo yet, such as trips made before photos existed, look the photo
// up after the page is sent. addCityPhoto skips cities it checked recently. One city at a time, so
// a list of many trips does not send Wikimedia a burst of requests.
function addMissingPhotos(rows: OverviewRow[]) {
  const destinations = new Set(
    rows.filter((row) => !row.image_url).map((row) => row.destination_id!)
  )
  if (destinations.size === 0) return
  after(async () => {
    for (const destinationId of destinations) await addCityPhoto(destinationId)
  })
}

type OverviewRow = {
  id: string | null
  title: string | null
  destination_id: number | null
  city: string | null
  country: string | null
  image_url: string | null
  image_credit: string | null
  image_source_url: string | null
  start_date: string | null
  end_date: string | null
  status: string | null
  organizer_id: string | null
  member_count: number | null
  item_count: number | null
}

// The view's columns are all nullable in the generated types, but never null in practice.
function toSummary(row: OverviewRow): TripSummary {
  return {
    id: row.id!,
    title: row.title,
    city: row.city!,
    country: row.country!,
    imageUrl: row.image_url,
    imageCredit: row.image_credit,
    imageSourceUrl: row.image_source_url,
    startDate: row.start_date!,
    endDate: row.end_date!,
    status: row.status as TripStatus,
    organizerId: row.organizer_id,
    memberCount: Number(row.member_count),
    itemCount: Number(row.item_count),
  }
}

type MemberRow = {
  role: string
  joined_at: string
  profile: { id: string; name: string; email: string }
}

function toMember(row: MemberRow): TripMember {
  return {
    ...row.profile,
    role: row.role as TripMember["role"],
    joinedAt: row.joined_at,
  }
}
