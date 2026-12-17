import { createClient } from "@supabase/supabase-js"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { createAdminClient } from "./admin"

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({ kind: "admin-client" })),
}))

describe("createAdminClient", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co")
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    vi.mocked(createClient).mockClear()
  })

  it("returns null when the secret key is not set", () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "")

    expect(createAdminClient()).toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })

  it("creates a client with the secret key that keeps no session", () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test")

    expect(createAdminClient()).toEqual({ kind: "admin-client" })
    expect(createClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "sb_secret_test",
      {
        auth: { persistSession: false, autoRefreshToken: false },
      }
    )
  })
})
