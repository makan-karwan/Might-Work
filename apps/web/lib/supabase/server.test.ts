import { createServerClient, type CookieMethodsServer } from "@supabase/ssr"
import { cookies } from "next/headers"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "./server"

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({ kind: "server-client" })),
}))
vi.mock("next/headers", () => ({ cookies: vi.fn() }))

const cookieStore = { getAll: vi.fn(), set: vi.fn() }

// Returns the cookie handlers that createClient passed to createServerClient.
function passedCookieMethods(): CookieMethodsServer {
  const options = vi.mocked(createServerClient).mock.calls[0]![2]
  return options.cookies as CookieMethodsServer
}

describe("createClient (server)", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co")
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    vi.mocked(createServerClient).mockClear()
    vi.mocked(cookies).mockResolvedValue(cookieStore as never)
    cookieStore.getAll.mockReset()
    cookieStore.set.mockReset()
  })

  it("creates a server client with the project URL and publishable key", async () => {
    const client = await createClient()

    expect(createServerClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "sb_publishable_test",
      expect.objectContaining({ cookies: expect.any(Object) })
    )
    expect(client).toEqual({ kind: "server-client" })
  })

  it("reads the session from the request cookies", async () => {
    cookieStore.getAll.mockReturnValue([{ name: "sb-token", value: "abc" }])
    await createClient()

    expect(passedCookieMethods().getAll()).toEqual([
      { name: "sb-token", value: "abc" },
    ])
  })

  it("writes refreshed session cookies", async () => {
    await createClient()

    passedCookieMethods().setAll!(
      [
        { name: "a", value: "1", options: { path: "/" } },
        { name: "b", value: "2", options: {} },
      ],
      {}
    )

    expect(cookieStore.set).toHaveBeenCalledWith("a", "1", { path: "/" })
    expect(cookieStore.set).toHaveBeenCalledWith("b", "2", {})
  })

  it("ignores the error Next.js throws when a Server Component tries to set cookies", async () => {
    cookieStore.set.mockImplementation(() => {
      throw new Error(
        "Cookies can only be modified in a Server Action or Route Handler"
      )
    })
    await createClient()

    expect(() =>
      passedCookieMethods().setAll!(
        [{ name: "a", value: "1", options: {} }],
        {}
      )
    ).not.toThrow()
  })

  it("fails early when the settings are missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "")

    await expect(createClient()).rejects.toThrow(/Missing/)
  })
})
