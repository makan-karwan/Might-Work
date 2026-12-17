import { NextRequest, NextResponse } from "next/server"
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server"
import { describe, expect, it, vi } from "vitest"

import { updateSession } from "@/lib/supabase/proxy"

import { config, proxy } from "./proxy"

vi.mock("@/lib/supabase/proxy", () => ({ updateSession: vi.fn() }))

describe("proxy", () => {
  it("refreshes the session and returns that response", async () => {
    const request = new NextRequest("http://localhost:3000/trips")
    const response = NextResponse.next()
    vi.mocked(updateSession).mockResolvedValue(response)

    await expect(proxy(request)).resolves.toBe(response)
    expect(updateSession).toHaveBeenCalledWith(request)
  })

  it.each(["/", "/trips/123", "/api/health", "/accounts"])(
    "runs on page and API requests: %s",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true)
    }
  )

  it.each([
    "/_next/static/chunk.js",
    "/_next/image",
    "/favicon.ico",
    "/logo.svg",
    "/photo.jpeg",
    "/pic.webp",
  ])("skips static files: %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false)
  })
})
