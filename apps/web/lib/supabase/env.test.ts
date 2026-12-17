import { describe, expect, it, vi } from "vitest"

import { getSupabaseEnv } from "./env"

const URL = "https://example.supabase.co"
const KEY = "sb_publishable_test"

describe("getSupabaseEnv", () => {
  it("returns the URL and publishable key when both are set", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL)
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", KEY)

    expect(getSupabaseEnv()).toEqual({ url: URL, publishableKey: KEY })
  })

  it("throws a helpful error when the URL is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "")
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", KEY)

    expect(() => getSupabaseEnv()).toThrow(/Copy apps\/web\/.env.example/)
  })

  it("throws a helpful error when the key is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL)
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "")

    expect(() => getSupabaseEnv()).toThrow(
      /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/
    )
  })
})
