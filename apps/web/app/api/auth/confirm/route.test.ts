import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "@/lib/supabase/server"
import { fakeSupabase, type FakeSupabase } from "@/lib/testing/fake-supabase"

import { GET } from "./route"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

let supabase: FakeSupabase

beforeEach(() => {
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
  supabase.auth.verifyOtp.mockResolvedValue({ error: null })
})

function get(query: string) {
  return GET(new NextRequest(`https://rebaz.test/api/auth/confirm?${query}`))
}

describe("GET /api/auth/confirm", () => {
  it("logs the person in and sends them to the next page", async () => {
    const response = await get("token_hash=abc&type=invite&next=/invitations")

    expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({
      type: "invite",
      token_hash: "abc",
    })
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("https://rebaz.test/invitations")
  })

  it("goes to the home page when no next page is given", async () => {
    const response = await get("token_hash=abc&type=invite")

    expect(response.headers.get("location")).toBe("https://rebaz.test/")
  })

  it.each(["https://evil.test/", "//evil.test/", "/\\evil.test/", "/\\/evil.test/", "http://["])(
    "never leaves the site (next=%s)",
    async (next) => {
      const response = await get(`token_hash=abc&type=invite&next=${encodeURIComponent(next)}`)

      expect(response.headers.get("location")).toBe("https://rebaz.test/")
    }
  )

  it("sends the person to log in when the link is invalid or expired", async () => {
    supabase.auth.verifyOtp.mockResolvedValue({ error: { message: "expired" } })

    const response = await get("token_hash=abc&type=invite&next=/invitations")

    expect(response.headers.get("location")).toBe("https://rebaz.test/accounts?error=link")
  })

  it.each(["type=invite", "token_hash=abc"])("rejects an incomplete link (%s)", async (query) => {
    const response = await get(query)

    expect(supabase.auth.verifyOtp).not.toHaveBeenCalled()
    expect(response.headers.get("location")).toBe("https://rebaz.test/accounts?error=link")
  })
})
