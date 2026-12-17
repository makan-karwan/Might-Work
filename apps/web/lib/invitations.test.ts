import { beforeEach, describe, expect, it, vi } from "vitest"

import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import {
  fakeQuery,
  fakeSupabase,
  type FakeSupabase,
} from "@/lib/testing/fake-supabase"

import {
  acceptInvitation,
  getInvitation,
  inviteToTrip,
  listMyInvitations,
  listTripInvitations,
} from "./invitations"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => null),
}))

const TRIP = "10000000-0000-0000-0000-000000000001"
const INVITE = "20000000-0000-0000-0000-000000000001"
let supabase: FakeSupabase

beforeEach(() => {
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
  vi.mocked(createAdminClient).mockReturnValue(null)
})

function logIn() {
  supabase.auth.getUser.mockResolvedValue({
    data: { user: { id: "u1" } },
    error: null,
  })
}

const invitationRow = {
  id: INVITE,
  trip_id: TRIP,
  city: "Erbil",
  country: "Iraq",
  start_date: "2027-01-10",
  end_date: "2027-01-15",
  member_count: 2,
  invited_by_name: "Alice",
  sent_at: "2026-12-11T10:00:00Z",
}

const invitation = {
  id: INVITE,
  tripId: TRIP,
  city: "Erbil",
  country: "Iraq",
  startDate: "2027-01-10",
  endDate: "2027-01-15",
  memberCount: 2,
  invitedByName: "Alice",
  sentAt: "2026-12-11T10:00:00Z",
}

describe("inviteToTrip", () => {
  it("creates the invitation without an email when no secret key is set", async () => {
    supabase.rpc.mockResolvedValue({ data: INVITE, error: null })

    expect(await inviteToTrip(TRIP, "Sam@Example.com")).toEqual({
      ok: true,
      data: { id: INVITE, emailed: false },
    })
    expect(supabase.rpc).toHaveBeenCalledWith("invite_to_trip", {
      p_trip_id: TRIP,
      p_email: "Sam@Example.com",
    })
  })

  it("sends Supabase's invitation email when it can", async () => {
    supabase.rpc.mockResolvedValue({ data: INVITE, error: null })
    const inviteUserByEmail = vi.fn(async () => ({ error: null }))
    vi.mocked(createAdminClient).mockReturnValue({
      auth: { admin: { inviteUserByEmail } },
    } as never)

    expect(await inviteToTrip(TRIP, " Sam@Example.com ")).toEqual({
      ok: true,
      data: { id: INVITE, emailed: true },
    })
    expect(inviteUserByEmail).toHaveBeenCalledWith("sam@example.com", {
      data: { invited: true },
    })
  })

  it("still succeeds when the email cannot be sent (e.g. they already have an account)", async () => {
    supabase.rpc.mockResolvedValue({ data: INVITE, error: null })
    const inviteUserByEmail = vi.fn(async () => ({
      error: { code: "email_exists" },
    }))
    vi.mocked(createAdminClient).mockReturnValue({
      auth: { admin: { inviteUserByEmail } },
    } as never)

    expect(await inviteToTrip(TRIP, "bob@example.com")).toEqual({
      ok: true,
      data: { id: INVITE, emailed: false },
    })
  })

  it("says Trip not found for an invalid trip id", async () => {
    expect(await inviteToTrip("nope", "a@b.c")).toEqual({
      ok: false,
      error: "Trip not found",
    })
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it("sends an empty email when the email is not text", async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { code: "22023", message: "Enter a valid email address" },
    })

    expect(await inviteToTrip(TRIP, 42 as never)).toEqual({
      ok: false,
      error: "Enter a valid email address.",
    })
    expect(supabase.rpc).toHaveBeenCalledWith("invite_to_trip", {
      p_trip_id: TRIP,
      p_email: "",
    })
  })

  it.each([
    [{ code: "42501", message: "Not logged in" }, "You need to log in first."],
    [{ code: "P0002", message: "Trip not found" }, "Trip not found"],
    [
      { code: "23505", message: "This person is already a member of the trip" },
      "This person is already a member of the trip.",
    ],
    [
      { code: "23505", message: "This person has already been invited" },
      "This person has already been invited.",
    ],
    [
      {
        code: "23505",
        message:
          'duplicate key value violates unique constraint "invitations_trip_id_email_key"',
      },
      "This person has already been invited.",
    ],
    [
      { code: "22023", message: "invalid parameter value" },
      "Something went wrong. Please try again.",
    ],
    [
      { code: "XX000", message: "boom" },
      "Something went wrong. Please try again.",
    ],
  ])("explains database error %#", async (error, message) => {
    supabase.rpc.mockResolvedValue({ data: null, error })

    expect(await inviteToTrip(TRIP, "a@b.c")).toEqual({
      ok: false,
      error: message,
    })
  })
})

describe("listTripInvitations", () => {
  it("lists the trip's pending invitations, newest first", async () => {
    logIn()
    const query = fakeQuery({
      data: [
        {
          id: INVITE,
          email: "sam@example.com",
          sent_at: "2026-12-11",
          sender: { name: "Alice" },
        },
        {
          id: "i2",
          email: "kim@example.com",
          sent_at: "2026-12-10",
          sender: null,
        },
      ],
    })
    supabase.from
      .mockReturnValueOnce(fakeQuery({ data: { user_id: "u1" } }))
      .mockReturnValueOnce(query)

    expect(await listTripInvitations(TRIP)).toEqual({
      ok: true,
      data: [
        {
          id: INVITE,
          email: "sam@example.com",
          invitedByName: "Alice",
          sentAt: "2026-12-11",
        },
        {
          id: "i2",
          email: "kim@example.com",
          invitedByName: null,
          sentAt: "2026-12-10",
        },
      ],
    })
    expect(query.calls).toContainEqual(["eq", ["trip_id", TRIP]])
    expect(query.calls).toContainEqual(["eq", ["status", "pending"]])
  })

  it("says Trip not found for a trip the user is not on", async () => {
    logIn()
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await listTripInvitations(TRIP)).toEqual({
      ok: false,
      error: "Trip not found",
    })
  })

  it("passes on database errors", async () => {
    logIn()
    supabase.from
      .mockReturnValueOnce(fakeQuery({ data: { user_id: "u1" } }))
      .mockReturnValueOnce(fakeQuery({ error: { message: "timeout" } }))

    expect(await listTripInvitations(TRIP)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("listMyInvitations", () => {
  it("asks a visitor to log in", async () => {
    expect(await listMyInvitations()).toEqual({
      ok: false,
      error: "You need to log in first.",
    })
  })

  it("lists the invitations sent to the user", async () => {
    logIn()
    supabase.rpc.mockResolvedValue({ data: [invitationRow], error: null })

    expect(await listMyInvitations()).toEqual({ ok: true, data: [invitation] })
    expect(supabase.rpc).toHaveBeenCalledWith("my_invitations", {})
  })

  it("passes on database errors", async () => {
    logIn()
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: "timeout" },
    })

    expect(await listMyInvitations()).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("getInvitation", () => {
  it("asks a visitor to log in", async () => {
    expect(await getInvitation(INVITE)).toEqual({
      ok: false,
      error: "You need to log in first.",
    })
  })

  it("opens an invitation from its link", async () => {
    logIn()
    supabase.rpc.mockResolvedValue({ data: [invitationRow], error: null })

    expect(await getInvitation(INVITE)).toEqual({ ok: true, data: invitation })
    expect(supabase.rpc).toHaveBeenCalledWith("my_invitations", {
      p_invitation_id: INVITE,
    })
  })

  it("says Invitation not found for an invalid or used link", async () => {
    logIn()
    supabase.rpc.mockResolvedValue({ data: [], error: null })

    expect(await getInvitation(INVITE)).toEqual({
      ok: false,
      error: "Invitation not found",
    })
  })

  it("says Invitation not found for a malformed id", async () => {
    logIn()

    expect(await getInvitation("x")).toEqual({
      ok: false,
      error: "Invitation not found",
    })
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it("passes on database errors", async () => {
    logIn()
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: "timeout" },
    })

    expect(await getInvitation(INVITE)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("acceptInvitation", () => {
  it("joins the trip and returns its id", async () => {
    supabase.rpc.mockResolvedValue({ data: TRIP, error: null })

    expect(await acceptInvitation(INVITE)).toEqual({
      ok: true,
      data: { tripId: TRIP },
    })
    expect(supabase.rpc).toHaveBeenCalledWith("accept_invitation", {
      p_invitation_id: INVITE,
    })
  })

  it("says Invitation not found for a malformed id", async () => {
    expect(await acceptInvitation("x")).toEqual({
      ok: false,
      error: "Invitation not found",
    })
  })

  it.each([
    [
      { code: "P0002", message: "Invitation not found" },
      "Invitation not found",
    ],
    [{ code: "42501", message: "denied" }, "You need to log in first."],
    [
      { code: "XX000", message: "boom" },
      "Something went wrong. Please try again.",
    ],
  ])("explains database error %#", async (error, message) => {
    supabase.rpc.mockResolvedValue({ data: null, error })

    expect(await acceptInvitation(INVITE)).toEqual({
      ok: false,
      error: message,
    })
  })
})
