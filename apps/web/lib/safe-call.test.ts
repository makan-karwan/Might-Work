import { describe, expect, it } from "vitest"

import { CONNECTION_PROBLEM, safeCall } from "./safe-call"

describe("safeCall", () => {
  it("gives back what the server function returned", async () => {
    expect(await safeCall(async () => ({ ok: true, data: 42 }))).toEqual({
      ok: true,
      data: 42,
    })
    expect(
      await safeCall(async () => ({ ok: false, error: "Trip not found" }))
    ).toEqual({
      ok: false,
      error: "Trip not found",
    })
  })

  it("turns a request that fails outright into a message", async () => {
    const offline = () => Promise.reject(new TypeError("Failed to fetch"))

    expect(await safeCall(offline)).toEqual({
      ok: false,
      error: CONNECTION_PROBLEM,
    })
  })
})
