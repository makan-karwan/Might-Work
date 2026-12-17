import { redirect } from "next/navigation"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { getCurrentUser } from "@/lib/accounts"

import { getSessionUser, requireUser } from "./session"

vi.mock("@/lib/accounts", () => ({ getCurrentUser: vi.fn() }))
vi.mock("next/navigation", () => ({
  // Like Next.js, stop the page from rendering any further.
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect ${url}`)
  }),
}))

const SARA = {
  id: "u1",
  name: "Sara",
  email: "sara@example.com",
  needsSetup: false,
}

beforeEach(() => {
  vi.mocked(getCurrentUser).mockResolvedValue(SARA)
})

describe("getSessionUser", () => {
  it("gives the logged-in user", async () => {
    expect(await getSessionUser()).toEqual(SARA)
  })
})

describe("requireUser", () => {
  it("gives the logged-in user", async () => {
    expect(await requireUser("/trips")).toEqual(SARA)
    expect(redirect).not.toHaveBeenCalled()
  })

  it("sends a visitor to log in, then back to the same page", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null)

    await expect(requireUser("/invitations/abc")).rejects.toThrow(
      "redirect /accounts?next=%2Finvitations%2Fabc"
    )
  })

  it("sends someone who still has to choose a password to the invitations page", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ ...SARA, needsSetup: true })

    await expect(requireUser("/trips")).rejects.toThrow("redirect /invitations")
  })

  it("lets them finish signing up on the invitations page", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ ...SARA, needsSetup: true })

    expect(await requireUser("/invitations")).toEqual({
      ...SARA,
      needsSetup: true,
    })
  })
})
