import { createServerClient, type CookieMethodsServer } from "@supabase/ssr"
import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { fakeQuery } from "@/lib/testing/fake-supabase"

import { updateSession } from "./proxy"

const TRIP = "10000000-0000-0000-0000-000000000001"
const getUser = vi.fn()
const from = vi.fn()

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({ auth: { getUser }, from })),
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
    from.mockReset()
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

    expect(passedCookieMethods().getAll()).toEqual([
      { name: "sb-token", value: "abc" },
    ])
  })

  it("puts refreshed cookies and no-cache headers on the response", async () => {
    const request = requestWithCookie("sb-token=old")
    getUser.mockImplementation(async () => {
      passedCookieMethods().setAll!(
        [
          {
            name: "sb-token",
            value: "new",
            options: { path: "/", httpOnly: true },
          },
        ],
        {
          "Cache-Control":
            "private, no-cache, no-store, must-revalidate, max-age=0",
        }
      )
      return { data: { user: null }, error: null }
    })

    const response = await updateSession(request)

    expect(request.cookies.get("sb-token")?.value).toBe("new")
    expect(response.cookies.get("sb-token")).toMatchObject({
      value: "new",
      path: "/",
      httpOnly: true,
    })
    expect(response.headers.get("Cache-Control")).toBe(
      "private, no-cache, no-store, must-revalidate, max-age=0"
    )
  })

  describe("trip pages (US-12, NFR-03)", () => {
    const open = (path: string, method = "GET") =>
      updateSession(new NextRequest(`http://localhost:3000${path}`, { method }))
    const refusedTo = (response: Response) =>
      response.headers.get("x-middleware-rewrite")

    beforeEach(() => {
      getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null })
    })

    it("lets a member in", async () => {
      from.mockReturnValueOnce(fakeQuery({ data: { user_id: "u1" } }))

      expect(refusedTo(await open(`/trips/${TRIP}/itinerary`))).toBeNull()
      expect(from).toHaveBeenCalledWith("trip_members")
    })

    it.each([
      `/trips/${TRIP}`,
      `/trips/${TRIP}/itinerary`,
      `/trips/${TRIP}/expenses`,
    ])(
      "shows the 403 page to someone who is not on the trip (%s)",
      async (path) => {
        from.mockReturnValueOnce(fakeQuery({ data: null }))

        expect(refusedTo(await open(path))).toBe(
          "http://localhost:3000/no-access"
        )
      }
    )

    it("refuses an address that is not a trip without asking the database", async () => {
      expect(refusedTo(await open("/trips/nonsense"))).toBe(
        "http://localhost:3000/no-access"
      )
      expect(from).not.toHaveBeenCalled()
    })

    it("keeps the refreshed session when it refuses", async () => {
      from.mockReturnValueOnce(fakeQuery({ data: null }))
      getUser.mockImplementation(async () => {
        passedCookieMethods().setAll!(
          [{ name: "sb-token", value: "new", options: { path: "/" } }],
          {}
        )
        return { data: { user: { id: "u1" } }, error: null }
      })

      expect(
        (await open(`/trips/${TRIP}`)).cookies.get("sb-token")?.value
      ).toBe("new")
    })

    it("leaves it to the page when the check fails", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {})
      from.mockReturnValueOnce(fakeQuery({ error: { message: "timeout" } }))

      expect(refusedTo(await open(`/trips/${TRIP}`))).toBeNull()
    })

    it("does not check visitors, other pages or server functions", async () => {
      await open("/trips/new")
      await open(`/trips/${TRIP}`, "POST")
      getUser.mockResolvedValue({ data: { user: null }, error: null })
      await open(`/trips/${TRIP}`)

      expect(from).not.toHaveBeenCalled()
    })
  })

  it("fails early when the settings are missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "")

    await expect(updateSession(requestWithCookie())).rejects.toThrow(/Missing/)
  })
})
