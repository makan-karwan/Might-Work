import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "@/lib/supabase/server"

import { GET } from "./route"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

const rpc = vi.fn()

describe("GET /api/health", () => {
  beforeEach(() => {
    rpc.mockReset()
    vi.restoreAllMocks()
    vi.mocked(createClient).mockResolvedValue({ rpc } as never)
  })

  it("reports ok when the database answers", async () => {
    rpc.mockResolvedValue({ data: true, error: null })

    const response = await GET()

    expect(rpc).toHaveBeenCalledWith("health_check")
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: "ok",
      database: "connected",
    })
  })

  it("reports 503 without the database error message, and logs it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    rpc.mockResolvedValue({
      data: null,
      error: { message: "connection refused" },
    })

    const response = await GET()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      status: "error",
      database: "unavailable",
    })
    expect(log).toHaveBeenCalledWith("Health check failed:", {
      message: "connection refused",
    })
  })

  it("reports 503 when the database gives an unexpected answer", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    rpc.mockResolvedValue({ data: false, error: null })

    const response = await GET()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      status: "error",
      database: "unavailable",
    })
    expect(log).toHaveBeenCalledWith(
      "Health check failed:",
      "unexpected answer: false"
    )
  })

  it("reports 503 without the exception text when the client cannot be created", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const failureToCreate = new Error("Missing NEXT_PUBLIC_SUPABASE_URL")
    vi.mocked(createClient).mockRejectedValue(failureToCreate)

    const response = await GET()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      status: "error",
      database: "unavailable",
    })
    expect(log).toHaveBeenCalledWith("Health check failed:", failureToCreate)
  })

  it("reports 503 when something that is not an Error is thrown", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    vi.mocked(createClient).mockRejectedValue("boom")

    const response = await GET()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      status: "error",
      database: "unavailable",
    })
    expect(log).toHaveBeenCalledWith("Health check failed:", "boom")
  })
})
