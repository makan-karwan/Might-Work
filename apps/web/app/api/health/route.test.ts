import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "@/lib/supabase/server"

import { GET } from "./route"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

const rpc = vi.fn()

describe("GET /api/health", () => {
  beforeEach(() => {
    rpc.mockReset()
    vi.mocked(createClient).mockResolvedValue({ rpc } as never)
  })

  it("reports ok when the database answers", async () => {
    rpc.mockResolvedValue({ data: true, error: null })

    const response = await GET()

    expect(rpc).toHaveBeenCalledWith("health_check")
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: "ok", database: "connected" })
  })

  it("reports 503 with the database error message", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "connection refused" } })

    const response = await GET()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ status: "error", database: "connection refused" })
  })

  it("reports 503 when the database gives an unexpected answer", async () => {
    rpc.mockResolvedValue({ data: false, error: null })

    const response = await GET()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ status: "error", database: "Unexpected response" })
  })

  it("reports 503 when the client cannot be created", async () => {
    vi.mocked(createClient).mockRejectedValue(new Error("Missing NEXT_PUBLIC_SUPABASE_URL"))

    const response = await GET()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ status: "error", database: "Missing NEXT_PUBLIC_SUPABASE_URL" })
  })

  it("reports 503 when something that is not an Error is thrown", async () => {
    vi.mocked(createClient).mockRejectedValue("boom")

    const response = await GET()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ status: "error", database: "Unknown error" })
  })
})
