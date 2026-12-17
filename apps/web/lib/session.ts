// Who is logged in, for the trip and invitation pages (issue #20).

import { redirect } from "next/navigation"
import { cache } from "react"

import { getCurrentUser, type CurrentUser } from "@/lib/accounts"
import { INVITATIONS_PATH, loginPath } from "@/lib/paths"

// The logged-in user, looked up once per request even when the layout and the page both ask.
export const getSessionUser = cache(getCurrentUser)

// For pages that need someone logged in. A visitor is sent to log in or register, and comes back
// to `currentPath` afterwards (US-07). Someone who joined from an invitation email and has not yet
// chosen their name and password finishes signing up on the invitations page first.
export async function requireUser(currentPath: string): Promise<CurrentUser> {
  const user = await getSessionUser()
  if (!user) redirect(loginPath(currentPath))
  if (user.needsSetup && currentPath !== INVITATIONS_PATH)
    redirect(INVITATIONS_PATH)
  return user
}
