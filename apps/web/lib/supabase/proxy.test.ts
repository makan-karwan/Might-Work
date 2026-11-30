import { createServerClient, type CookieMethodsServer } from "@supabase/ssr"
import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { updateSession } from "./proxy"

const getUser = vi.fn()

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({ auth: { getUser } })),
}))

// Returns the cookie handlers that updateSession passed to createServerClient.
function passedCookieMethods(): CookieMethodsServer {
  const options = vi.mocked(createServerClient).mock.calls[0]![2]
  return options.cookies as CookieMethodsServer
}

function requestWithCookie(cookie?: string) {
  return new NextRequest("http://localhost:3000/trips", {
    headers: cookie ? { cookie } : {},
  })
}

describe("updateSession", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co")
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    vi.mocked(createServerClient).mockClear()
    getUser.mockReset().mockResolvedValue({ data: { user: null }, error: null })
  })

  it("checks the user with Supabase so the session gets refreshed", async () => {
    await updateSession(requestWithCookie())

    expect(createServerClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "sb_publishable_test",
      expect.any(Object)
    )
    expect(getUser).toHaveBeenCalledOnce()
  })

  it("lets the request through when nothing needs refreshing", async () => {
    const response = await updateSession(requestWithCookie())

    expect(response.status).toBe(200)
    expect(response.headers.get("x-middleware-next")).toBe("1")
    expect(response.cookies.getAll()).toEqual([])
  })

  it("gives Supabase the cookies from the request", async () => {
    await updateSession(requestWithCookie("sb-token=abc"))

    expect(passedCookieMethods().getAll()).toEqual([{ name: "sb-token", value: "abc" }])
  })

  it("puts refreshed cookies and no-cache headers on the response", async () => {
    const request = requestWithCookie("sb-token=old")
    getUser.mockImplementation(async () => {
      passedCookieMethods().setAll!(
        [{ name: "sb-token", value: "new", options: { path: "/", httpOnly: true } }],
        { "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0" }
      )
      return { data: { user: null }, error: null }
    })

    const response = await updateSession(request)

    expect(request.cookies.get("sb-token")?.value).toBe("new")
    expect(response.cookies.get("sb-token")).toMatchObject({ value: "new", path: "/", httpOnly: true })
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache, no-store, must-revalidate, max-age=0")
  })

  it("fails early when the settings are missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "")

    await expect(updateSession(requestWithCookie())).rejects.toThrow(/Missing/)
  })
})
