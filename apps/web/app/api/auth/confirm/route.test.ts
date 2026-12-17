import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "@/lib/supabase/server"
import { fakeSupabase, type FakeSupabase } from "@/lib/testing/fake-supabase"

import { GET } from "./route"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
// Like the real one, redirect() stops the function by throwing.
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`)
  },
}))

let supabase: FakeSupabase

beforeEach(() => {
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
  supabase.auth.verifyOtp.mockResolvedValue({ error: null })
  supabase.auth.exchangeCodeForSession.mockResolvedValue({ error: null })
})

// Opens the link and gives back where it redirects to.
async function open(query: string): Promise<string> {
  const request = new NextRequest(
    `https://rebaz.test/api/auth/confirm?${query}`
  )
  try {
    await GET(request)
  } catch (error) {
    return (error as Error).message
  }
  return "no redirect"
}

describe("GET /api/auth/confirm", () => {
  it("logs the person in and sends them to the next page", async () => {
    expect(await open("token_hash=abc&type=invite&next=/invitations")).toBe(
      "redirect /invitations"
    )
    expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({
      type: "invite",
      token_hash: "abc",
    })
  })

  it("goes to My trips when no next page is given", async () => {
    expect(await open("token_hash=abc&type=invite")).toBe("redirect /trips")
  })

  it.each([
    "https://evil.test/",
    "//evil.test/",
    "/\\evil.test/",
    "/\\/evil.test/",
    "/.//evil.test/",
    "http://[",
  ])("never leaves the site (next=%s)", async (next) => {
    const query = `next=${encodeURIComponent(next)}`

    expect(await open(`token_hash=abc&type=invite&${query}`)).toBe(
      "redirect /trips"
    )
    expect(await open(query)).toBe(
      "redirect /accounts?next=%2Ftrips&error=link"
    )
  })

  it("sends the person to log in when the link is invalid or expired", async () => {
    supabase.auth.verifyOtp.mockResolvedValue({ error: { message: "expired" } })

    expect(await open("token_hash=abc&type=invite&next=/invitations")).toBe(
      "redirect /accounts?next=%2Finvitations&error=link"
    )
  })

  it.each(["type=invite", "token_hash=abc"])(
    "rejects an incomplete link (%s)",
    async (query) => {
      expect(await open(query)).toBe(
        "redirect /accounts?next=%2Ftrips&error=link"
      )
      expect(supabase.auth.verifyOtp).not.toHaveBeenCalled()
    }
  )

  it("logs in someone who just confirmed their email and sends them to the next page", async () => {
    expect(await open("next=%2Finvitations%2Fabc&code=xyz")).toBe(
      "redirect /invitations/abc"
    )
    expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledWith("xyz")
  })

  it("asks them to log in, without an error, when they confirmed in another browser", async () => {
    supabase.auth.exchangeCodeForSession.mockResolvedValue({
      error: { message: "no verifier" },
    })

    expect(await open("next=%2Finvitations%2Fabc&code=xyz")).toBe(
      "redirect /accounts?next=%2Finvitations%2Fabc"
    )
  })

  // What Supabase adds to the address when the link in the email has expired or was already used.
  const USED_LINK =
    "error=access_denied&error_code=otp_expired&next=%2Finvitations%2Fabc"

  it("keeps the next page when the confirmation link has expired", async () => {
    expect(await open(USED_LINK)).toBe(
      "redirect /accounts?next=%2Finvitations%2Fabc&error=link"
    )
  })

  it("goes on to the next page when a used link is opened by someone still logged in", async () => {
    supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: "u1" } },
      error: null,
    })

    expect(await open(USED_LINK)).toBe("redirect /invitations/abc")
  })
})
