import { createBrowserClient } from "@supabase/ssr"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "./client"

vi.mock("@supabase/ssr", () => ({ createBrowserClient: vi.fn(() => ({ kind: "browser-client" })) }))

describe("createClient (browser)", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co")
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
  })

  it("creates a browser client with the project URL and publishable key", () => {
    const client = createClient()

    expect(createBrowserClient).toHaveBeenCalledWith("https://example.supabase.co", "sb_publishable_test")
    expect(client).toEqual({ kind: "browser-client" })
  })

  it("fails early when the settings are missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "")

    expect(() => createClient()).toThrow(/Missing NEXT_PUBLIC_SUPABASE_URL/)
  })
})
