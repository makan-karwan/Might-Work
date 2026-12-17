"use server"

// User accounts (issue #59): register, log in, log out, delete the account, and who is logged in.
// Supabase Auth stores the password (hashed) and keeps the session in cookies, so the user stays
// logged in between pages. The database creates the profile (name, email) on registration.

import { headers } from "next/headers"

import { confirmEmailPath } from "@/lib/paths"
import {
  cleanText,
  failure,
  NOT_LOGGED_IN,
  success,
  unexpectedError,
  type Result,
} from "@/lib/result"
import { createClient } from "@/lib/supabase/server"

// `needsSetup` is true for someone who joined from an invitation email and has not yet chosen
// their name and password (see finishInvitedSignUp).
export type CurrentUser = {
  id: string
  name: string
  email: string
  needsSetup: boolean
}

const MIN_PASSWORD_LENGTH = 8
const MAX_NAME_LENGTH = 100
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EMAIL_TAKEN = "An account with this email already exists."
const TOO_MANY_ATTEMPTS =
  "Too many attempts. Please wait a moment and try again."

// US-01: register with a name, email and password. `needsConfirmation` is true when the project
// asks new users to confirm their email before they can log in. The link in that email then leads
// to `next`, the page the person was on (US-07).
export async function register(input: {
  name: string
  email: string
  password: string
  next?: string
}): Promise<Result<{ needsConfirmation: boolean }>> {
  const name = cleanText(input?.name)
  const email = cleanText(input?.email)?.toLowerCase()
  const password = typeof input?.password === "string" ? input.password : ""

  if (!name || name.length > MAX_NAME_LENGTH) {
    return failure(`Enter your name (up to ${MAX_NAME_LENGTH} characters).`)
  }
  if (!email || !EMAIL_PATTERN.test(email))
    return failure("Enter a valid email address.")
  if (password.length < MIN_PASSWORD_LENGTH) {
    return failure(
      `Your password must be at least ${MIN_PASSWORD_LENGTH} characters.`
    )
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { name },
      emailRedirectTo: await confirmEmailUrl(input.next),
    },
  })

  if (error) return explainSignUpError(error)
  // With email confirmation on, Supabase hides whether the email is used by returning a user with
  // no identities instead of an error.
  if (data.user?.identities?.length === 0) return failure(EMAIL_TAKEN)

  return success({ needsConfirmation: data.session === null })
}

// Sign-up errors that tell the person what to do are replaced by our own wording. Others are
// logged and shown as a general message.
function explainSignUpError(error: {
  code?: string
  message: string
}): Result<never> {
  switch (error.code) {
    case "user_already_exists":
      return failure(EMAIL_TAKEN)
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return failure(TOO_MANY_ATTEMPTS)
    case "weak_password":
      return explainPasswordError(error)
    default:
      return unexpectedError(error)
  }
}

// The full address for the link in the confirmation email. Supabase only accepts addresses listed
// in the project. It uses its Site URL for any other one, or when there is no usable origin.
async function confirmEmailUrl(next: unknown): Promise<string | undefined> {
  const origin = (await headers()).get("origin") ?? ""
  const path = confirmEmailPath(next)
  return URL.canParse(path, origin)
    ? new URL(path, origin).toString()
    : undefined
}

// US-02: log in with email and password.
export async function logIn(input: {
  email: string
  password: string
}): Promise<Result> {
  const email = cleanText(input?.email)?.toLowerCase()
  const password = typeof input?.password === "string" ? input.password : ""
  if (!email || !password) return failure("Enter your email and password.")

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    return failure(
      error.code === "email_not_confirmed"
        ? "Confirm your email address before logging in."
        : "Wrong email or password."
    )
  }
  return success(null)
}

// US-02: log out. Only this browser's session ends; the user stays logged in on other devices.
export async function logOut(): Promise<Result> {
  const supabase = await createClient()
  const { error } = await supabase.auth.signOut({ scope: "local" })
  return error ? unexpectedError(error) : success(null)
}

// US-03: delete the account. The database removes the login, the name and email (NFR-04) and the
// trip memberships; trips and items the user added stay for the other members.
export async function deleteAccount(): Promise<Result> {
  const supabase = await createClient()
  const { error } = await supabase.rpc("delete_account")
  if (error)
    return error.code === "42501"
      ? failure(NOT_LOGGED_IN)
      : unexpectedError(error)

  // The login no longer exists, so only clear the session cookies in this browser.
  await supabase.auth.signOut({ scope: "local" })
  return success(null)
}

// The logged-in user's name and email (for the header menu), or null when nobody is logged in.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, name, email")
    .eq("id", user.id)
    .maybeSingle()

  return (
    profile && { ...profile, needsSetup: user.user_metadata?.invited === true }
  )
}

// For someone who arrived from an invitation email (issue #63): Supabase created their account
// and logged them in, so they choose their name and password here to finish signing up.
export async function finishInvitedSignUp(input: {
  name: string
  password: string
}): Promise<Result> {
  const name = cleanText(input?.name)
  const password = typeof input?.password === "string" ? input.password : ""

  if (!name || name.length > MAX_NAME_LENGTH) {
    return failure(`Enter your name (up to ${MAX_NAME_LENGTH} characters).`)
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return failure(
      `Your password must be at least ${MIN_PASSWORD_LENGTH} characters.`
    )
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return failure(NOT_LOGGED_IN)

  // The name goes first and the password second, because the password step also sets
  // `invited: false`, which is what ends the setup (see getCurrentUser). If the name fails, nothing
  // has changed. If the password fails, only the name was saved and the person is still asked to
  // finish, so they can submit the form again. The other order could leave a new password and no
  // name, with no way back to this form.
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ name })
    .eq("id", user.id)
  if (profileError) return unexpectedError(profileError)

  const { error } = await supabase.auth.updateUser({
    password,
    data: { name, invited: false },
  })
  if (error) return explainPasswordError(error)

  return success(null)
}

// Auth messages that tell the person what to fix are replaced by our own wording. Others are
// logged and shown as a general message.
function explainPasswordError(error: {
  code?: string
  message: string
}): Result<never> {
  switch (error.code) {
    case "weak_password":
      return failure("Choose a stronger password.")
    case "same_password":
      return failure("Choose a different password from your current one.")
    case "session_expired":
    case "session_not_found":
      return failure(NOT_LOGGED_IN)
    default:
      return unexpectedError(error)
  }
}
