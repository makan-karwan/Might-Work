"use server"

// Invite people by email and accept invitations (issue #63, US-06, US-07).
// The link to an invitation is /invitations/<id>; the page can show it with "Copy link".

import {
  failure,
  NOT_LOGGED_IN,
  success,
  unexpectedError,
  type Result,
} from "@/lib/result"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import {
  getUserId,
  isId,
  requireTripMember,
  TRIP_NOT_FOUND,
} from "@/lib/trip-access"

export type TripInvitation = {
  id: string
  email: string
  invitedByName: string | null
  sentAt: string
}

export type MyInvitation = {
  id: string
  tripId: string
  city: string
  country: string
  startDate: string
  endDate: string
  memberCount: number
  invitedByName: string | null
  sentAt: string
}

const INVITATION_NOT_FOUND = "Invitation not found"
const ALREADY_INVITED = "This person has already been invited"

// The messages invite_to_trip() raises itself, which are written for the user. Postgres's own
// errors (for example a unique-constraint violation when two members invite the same address at
// once) reuse the same error codes, so the code alone cannot tell them apart: only a message
// from this list is shown as it is.
const INVITE_MESSAGES = new Set([
  "Enter a valid email address",
  "This person is already a member of the trip",
  ALREADY_INVITED,
])

// US-06: invite someone to the trip by email. Any member can invite. `emailed` says whether an
// invitation email was sent: Supabase only emails people who do not have an account yet (and only
// when SUPABASE_SECRET_KEY is set). People who already have an account see the invitation on
// My trips, and anyone can be sent the link by hand.
export async function inviteToTrip(
  tripId: string,
  email: string
): Promise<Result<{ id: string; emailed: boolean }>> {
  if (!isId(tripId)) return failure(TRIP_NOT_FOUND)

  const supabase = await createClient()
  const { data: id, error } = await supabase.rpc("invite_to_trip", {
    p_trip_id: tripId,
    p_email: typeof email === "string" ? email : "",
  })

  if (error) {
    switch (error.code) {
      case "42501":
        return failure(NOT_LOGGED_IN)
      case "P0002":
        return failure(TRIP_NOT_FOUND)
      case "22023": // Invalid email
      case "23505": // Already a member, or already invited
        if (INVITE_MESSAGES.has(error.message))
          return failure(`${error.message}.`)
        // Two members inviting the same address at once reach the unique constraint instead.
        if (error.code === "23505") return failure(`${ALREADY_INVITED}.`)
        return unexpectedError(error)
      default:
        return unexpectedError(error)
    }
  }

  return success({
    id,
    emailed: await sendInvitationEmail(email.trim().toLowerCase()),
  })
}

// Sends Supabase Auth's invitation email, which creates the account and logs the person in when
// they click it (see app/auth/confirm). Never fails the invitation itself.
async function sendInvitationEmail(email: string): Promise<boolean> {
  const admin = createAdminClient()
  if (!admin) return false

  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { invited: true },
  })
  return !error
}

// The trip's pending invitations, for the Members tab.
export async function listTripInvitations(
  tripId: string
): Promise<Result<TripInvitation[]>> {
  const supabase = await createClient()
  const access = await requireTripMember(supabase, tripId)
  if (!access.ok) return access

  const { data, error } = await supabase
    .from("invitations")
    .select("id, email, sent_at, sender:profiles(name)")
    .eq("trip_id", access.data.tripId)
    .eq("status", "pending")
    .order("sent_at", { ascending: false })

  if (error) return unexpectedError(error)
  return success(
    data.map((row) => ({
      id: row.id,
      email: row.email,
      invitedByName: row.sender?.name ?? null,
      sentAt: row.sent_at,
    }))
  )
}

// The pending invitations sent to the logged-in user, for the banner on My trips.
export async function listMyInvitations(): Promise<Result<MyInvitation[]>> {
  const supabase = await createClient()
  if (!(await getUserId(supabase))) return failure(NOT_LOGGED_IN)

  const { data, error } = await supabase.rpc("my_invitations", {})
  if (error) return unexpectedError(error)
  return success(data.map(toMyInvitation))
}

// One invitation, opened from its link: the trip's destination, dates, member count and who sent
// it. "Invitation not found" for an invalid or already-used link, or one sent to someone else.
export async function getInvitation(
  invitationId: string
): Promise<Result<MyInvitation>> {
  const supabase = await createClient()
  if (!(await getUserId(supabase))) return failure(NOT_LOGGED_IN)
  if (!isId(invitationId)) return failure(INVITATION_NOT_FOUND)

  const { data, error } = await supabase.rpc("my_invitations", {
    p_invitation_id: invitationId,
  })
  if (error) return unexpectedError(error)
  return data.length > 0
    ? success(toMyInvitation(data[0]!))
    : failure(INVITATION_NOT_FOUND)
}

// US-07: accept an invitation. The user joins the trip; returns the trip id to open.
export async function acceptInvitation(
  invitationId: string
): Promise<Result<{ tripId: string }>> {
  if (!isId(invitationId)) return failure(INVITATION_NOT_FOUND)

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("accept_invitation", {
    p_invitation_id: invitationId,
  })

  if (error) {
    if (error.code === "P0002") return failure(INVITATION_NOT_FOUND)
    if (error.code === "42501") return failure(NOT_LOGGED_IN)
    return unexpectedError(error)
  }
  return success({ tripId: data })
}

type MyInvitationRow = {
  id: string
  trip_id: string
  city: string
  country: string
  start_date: string
  end_date: string
  member_count: number
  invited_by_name: string | null
  sent_at: string
}

function toMyInvitation(row: MyInvitationRow): MyInvitation {
  return {
    id: row.id,
    tripId: row.trip_id,
    city: row.city,
    country: row.country,
    startDate: row.start_date,
    endDate: row.end_date,
    memberCount: Number(row.member_count),
    invitedByName: row.invited_by_name,
    sentAt: row.sent_at,
  }
}
