import { headers } from "next/headers"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "@/lib/supabase/server"
import {
  fakeQuery,
  fakeSupabase,
  type FakeSupabase,
} from "@/lib/testing/fake-supabase"

import {
  deleteAccount,
  finishInvitedSignUp,
  getCurrentUser,
  logIn,
  logOut,
  register,
} from "./accounts"

vi.mock("next/headers", () => ({ headers: vi.fn() }))
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

let supabase: FakeSupabase

beforeEach(() => {
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
})

describe("register", () => {
  const valid = {
    name: "  Alice ",
    email: " Alice@Example.com ",
    password: "secret12",
  }

  beforeEach(() => {
    vi.mocked(headers).mockResolvedValue(
      new Headers({ origin: "https://rebaz.test" }) as never
    )
  })

  it("signs up with the trimmed name and lower-case email", async () => {
    supabase.auth.signUp.mockResolvedValue({
      data: { user: { identities: [{}] }, session: {} },
      error: null,
    })

    const result = await register(valid)

    expect(supabase.auth.signUp).toHaveBeenCalledWith({
      email: "alice@example.com",
      password: "secret12",
      options: {
        data: { name: "Alice" },
        emailRedirectTo: "https://rebaz.test/api/auth/confirm?next=%2Ftrips",
      },
    })
    expect(result).toEqual({ ok: true, data: { needsConfirmation: false } })
  })

  it.each([
    ["/invitations/abc", "%2Finvitations%2Fabc"],
    ["https://evil.test/", "%2Ftrips"],
    [42, "%2Ftrips"],
  ])(
    "makes the confirmation email lead to the next page (%s)",
    async (next, expected) => {
      supabase.auth.signUp.mockResolvedValue({
        data: { user: { identities: [{}] }, session: null },
        error: null,
      })

      await register({ ...valid, next } as never)

      expect(supabase.auth.signUp).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({
            emailRedirectTo: `https://rebaz.test/api/auth/confirm?next=${expected}`,
          }),
        })
      )
    }
  )

  it.each([[{}], [{ origin: "null" }]])(
    "leaves the link to Supabase without a usable origin (%o)",
    async (requestHeaders) => {
      vi.mocked(headers).mockResolvedValue(
        new Headers(requestHeaders as HeadersInit) as never
      )
      supabase.auth.signUp.mockResolvedValue({
        data: { user: { identities: [{}] }, session: null },
        error: null,
      })

      expect(await register(valid)).toEqual({
        ok: true,
        data: { needsConfirmation: true },
      })
      expect(supabase.auth.signUp).toHaveBeenCalledWith(
        expect.objectContaining({
          options: { data: { name: "Alice" }, emailRedirectTo: undefined },
        })
      )
    }
  )

  it("says when the user must confirm their email first", async () => {
    supabase.auth.signUp.mockResolvedValue({
      data: { user: { identities: [{}] }, session: null },
      error: null,
    })

    expect(await register(valid)).toEqual({
      ok: true,
      data: { needsConfirmation: true },
    })
  })

  it.each([
    [{ ...valid, name: " " }, /name/],
    [{ ...valid, name: "x".repeat(101) }, /name/],
    [{ ...valid, email: "not-an-email" }, /valid email/],
    [{ ...valid, email: 42 }, /valid email/],
    [{ ...valid, password: "1234567" }, /at least 8/],
    [{ ...valid, password: undefined }, /at least 8/],
    [null, /name/],
  ])("rejects invalid input %#", async (input, message) => {
    const result = await register(input as never)

    expect(result).toEqual({ ok: false, error: expect.stringMatching(message) })
    expect(supabase.auth.signUp).not.toHaveBeenCalled()
  })

  it("rejects an email that is already used (confirmation off)", async () => {
    supabase.auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: {
        code: "user_already_exists",
        message: "User already registered",
      },
    })

    expect(await register(valid)).toEqual({
      ok: false,
      error: "An account with this email already exists.",
    })
  })

  it("rejects an email that is already used (confirmation on)", async () => {
    supabase.auth.signUp.mockResolvedValue({
      data: { user: { identities: [] }, session: null },
      error: null,
    })

    expect(await register(valid)).toEqual({
      ok: false,
      error: "An account with this email already exists.",
    })
  })

  it.each([
    ["weak_password", "Choose a stronger password."],
    [
      "over_email_send_rate_limit",
      "Too many attempts. Please wait a moment and try again.",
    ],
    [
      "over_request_rate_limit",
      "Too many attempts. Please wait a moment and try again.",
    ],
    ["signup_disabled", "Something went wrong. Please try again."],
  ])(
    "explains the sign-up error %s without showing the Auth text",
    async (code, message) => {
      supabase.auth.signUp.mockResolvedValue({
        data: { user: null, session: null },
        error: { code, message: "raw Auth text" },
      })

      expect(await register(valid)).toEqual({ ok: false, error: message })
    }
  )

  it("shows a general message for a sign-up error without a code", async () => {
    supabase.auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: "fetch failed" },
    })

    expect(await register(valid)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("logIn", () => {
  it("logs in with the lower-case email", async () => {
    supabase.auth.signInWithPassword.mockResolvedValue({ error: null })

    const result = await logIn({ email: "Bob@Example.com", password: "pw" })

    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "bob@example.com",
      password: "pw",
    })
    expect(result).toEqual({ ok: true, data: null })
  })

  it.each([
    { email: "", password: "pw" },
    { email: "a@b.c", password: 1 },
    undefined,
  ])("asks for both fields %#", async (input) => {
    expect(await logIn(input as never)).toEqual({
      ok: false,
      error: "Enter your email and password.",
    })
  })

  it("gives one message for a wrong email or password", async () => {
    supabase.auth.signInWithPassword.mockResolvedValue({
      error: {
        code: "invalid_credentials",
        message: "Invalid login credentials",
      },
    })

    expect(await logIn({ email: "a@b.c", password: "pw" })).toEqual({
      ok: false,
      error: "Wrong email or password.",
    })
  })

  it("asks to confirm the email when that is the problem", async () => {
    supabase.auth.signInWithPassword.mockResolvedValue({
      error: { code: "email_not_confirmed", message: "Email not confirmed" },
    })

    expect(await logIn({ email: "a@b.c", password: "pw" })).toEqual({
      ok: false,
      error: "Confirm your email address before logging in.",
    })
  })
})

describe("logOut", () => {
  it("signs out", async () => {
    expect(await logOut()).toEqual({ ok: true, data: null })
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" })
  })

  it("reports a sign-out error", async () => {
    supabase.auth.signOut.mockResolvedValue({
      error: { message: "network" },
    } as never)

    expect(await logOut()).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("deleteAccount", () => {
  it("deletes the account and clears the local session", async () => {
    expect(await deleteAccount()).toEqual({ ok: true, data: null })
    expect(supabase.rpc).toHaveBeenCalledWith("delete_account")
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" })
  })

  it("asks a visitor to log in", async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "Not logged in" },
    })

    expect(await deleteAccount()).toEqual({
      ok: false,
      error: "You need to log in first.",
    })
    expect(supabase.auth.signOut).not.toHaveBeenCalled()
  })

  it("passes on other database errors", async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { code: "XX000", message: "boom" },
    })

    expect(await deleteAccount()).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("getCurrentUser", () => {
  it("returns null for a visitor", async () => {
    expect(await getCurrentUser()).toBeNull()
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it("returns the logged-in user's name and email", async () => {
    supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: "u1" } },
      error: null,
    })
    const query = fakeQuery({
      data: { id: "u1", name: "Alice", email: "alice@example.com" },
    })
    supabase.from.mockReturnValueOnce(query)

    expect(await getCurrentUser()).toEqual({
      id: "u1",
      name: "Alice",
      email: "alice@example.com",
      needsSetup: false,
    })
    expect(supabase.from).toHaveBeenCalledWith("profiles")
    expect(query.calls).toContainEqual(["eq", ["id", "u1"]])
  })

  it("says when an invited user still has to choose a name and password", async () => {
    supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: "u1", user_metadata: { invited: true } } },
      error: null,
    })
    supabase.from.mockReturnValueOnce(
      fakeQuery({ data: { id: "u1", name: "sam", email: "sam@example.com" } })
    )

    expect(await getCurrentUser()).toEqual(
      expect.objectContaining({ needsSetup: true })
    )
  })

  it("returns null when the profile cannot be read", async () => {
    supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: "u1" } },
      error: null,
    })
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await getCurrentUser()).toBeNull()
  })
})

describe("finishInvitedSignUp", () => {
  beforeEach(() => {
    supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: "u1" } },
      error: null,
    })
    supabase.auth.updateUser.mockResolvedValue({ error: null })
  })

  it("sets the password and name", async () => {
    const profile = fakeQuery({ error: null })
    supabase.from.mockReturnValueOnce(profile)

    expect(
      await finishInvitedSignUp({ name: " Sam ", password: "secret12" })
    ).toEqual({
      ok: true,
      data: null,
    })
    expect(supabase.auth.updateUser).toHaveBeenCalledWith({
      password: "secret12",
      data: { name: "Sam", invited: false },
    })
    expect(supabase.from).toHaveBeenCalledWith("profiles")
    expect(profile.calls).toContainEqual(["update", [{ name: "Sam" }]])
    expect(profile.calls).toContainEqual(["eq", ["id", "u1"]])
  })

  it.each([
    [{ name: "", password: "secret12" }, /name/],
    [{ name: "x".repeat(101), password: "secret12" }, /name/],
    [{ name: "Sam", password: "123" }, /at least 8/],
    [{ name: "Sam", password: 12345678 }, /at least 8/],
    [undefined, /name/],
  ])("rejects invalid input %#", async (input, message) => {
    expect(await finishInvitedSignUp(input as never)).toEqual({
      ok: false,
      error: expect.stringMatching(message),
    })
    expect(supabase.auth.updateUser).not.toHaveBeenCalled()
  })

  it("asks a visitor to log in", async () => {
    supabase.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: null,
    })

    expect(
      await finishInvitedSignUp({ name: "Sam", password: "secret12" })
    ).toEqual({
      ok: false,
      error: "You need to log in first.",
    })
  })

  it("saves the name before the password", async () => {
    const order: string[] = []
    supabase.auth.updateUser.mockImplementation(async () => {
      order.push("password")
      return { error: null }
    })
    supabase.from.mockImplementationOnce(() => {
      order.push("name")
      return fakeQuery({ error: null })
    })

    await finishInvitedSignUp({ name: "Sam", password: "secret12" })

    expect(order).toEqual(["name", "password"])
  })

  it.each([
    ["weak_password", "Choose a stronger password."],
    ["same_password", "Choose a different password from your current one."],
    ["session_expired", "You need to log in first."],
    ["session_not_found", "You need to log in first."],
    ["unexpected_failure", "Something went wrong. Please try again."],
  ])(
    "explains the Auth error %s saving the password",
    async (code, message) => {
      supabase.from.mockReturnValueOnce(fakeQuery({ error: null }))
      supabase.auth.updateUser.mockResolvedValue({
        error: { code, message: "raw Auth text" },
      })

      expect(
        await finishInvitedSignUp({ name: "Sam", password: "secret12" })
      ).toEqual({
        ok: false,
        error: message,
      })
    }
  )

  it("does not change the password when the name cannot be saved", async () => {
    supabase.from.mockReturnValueOnce(
      fakeQuery({ error: { message: "denied" } })
    )

    expect(
      await finishInvitedSignUp({ name: "Sam", password: "secret12" })
    ).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
    expect(supabase.auth.updateUser).not.toHaveBeenCalled()
  })
})
