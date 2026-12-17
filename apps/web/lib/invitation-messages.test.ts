import { describe, expect, it, vi } from "vitest"

import { acceptInvitation, getInvitation } from "@/lib/invitations"
import { createClient } from "@/lib/supabase/server"
import { fakeSupabase } from "@/lib/testing/fake-supabase"

import { INVITATION_NOT_FOUND } from "./invitation-messages"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => null),
}))

// The invitation page shows "Invitation no longer valid" when it gets exactly this message, so
// these tests fail if lib/invitations.ts ever words it differently.
describe("INVITATION_NOT_FOUND", () => {
  it("matches what acceptInvitation says for a bad link", async () => {
    expect(await acceptInvitation("not-an-id")).toEqual({
      ok: false,
      error: INVITATION_NOT_FOUND,
    })
  })

  it("matches what getInvitation says for a used or someone else's link", async () => {
    const supabase = fakeSupabase()
    supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: "u1" } },
      error: null,
    })
    supabase.rpc.mockResolvedValue({ data: [], error: null })
    vi.mocked(createClient).mockResolvedValue(supabase as never)

    expect(await getInvitation("10000000-0000-0000-0000-000000000001")).toEqual(
      {
        ok: false,
        error: INVITATION_NOT_FOUND,
      }
    )
  })
})
