import { createServerClient, type CookieMethodsServer } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

import { NO_ACCESS_PATH, tripIdFromPath } from "@/lib/paths"
import { isTripMember } from "@/lib/trip-access"

import type { Database } from "./database.types"
import { getSupabaseEnv } from "./env"

type CookieToSet = Parameters<
  NonNullable<CookieMethodsServer["setAll"]>
>[0][number]

// Refreshes the user's session cookie on every request so Server Components always see a valid
// session, and refuses trip pages to people who are not on the trip. Called from apps/web/proxy.ts.
// Each page sends logged-out visitors to log in itself (see requireUser in lib/session.ts).
export async function updateSession(request: NextRequest) {
  // The cookies and headers Supabase wants on the response once it has refreshed the session.
  let refreshed: { cookies: CookieToSet[]; headers: Record<string, string> } = {
    cookies: [],
    headers: {},
  }
  const { url, publishableKey } = getSupabaseEnv()

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        // The page reads the refreshed cookies from the request; the browser gets them below.
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        )
        refreshed = { cookies: cookiesToSet, headers }
      },
    },
  })

  // Do not put code between createServerClient and getUser(): getUser() is what refreshes the
  // session, and anything in between can cause users to be logged out at random.
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Trip pages start streaming before they know who is asking, and by then the status is already
  // 200. So the answer for someone who is not on the trip, HTTP 403 (US-12, NFR-03), is decided
  // here. It is the same for a trip that does not exist, so nobody can find out which trips do.
  // Server functions are POST requests and check the membership themselves.
  const tripId =
    request.method === "GET" ? tripIdFromPath(request.nextUrl.pathname) : null
  const access =
    user && tripId ? await isTripMember(supabase, user.id, tripId) : null
  // When the check itself fails, the page loads as usual and says what went wrong.
  const isRefused = access?.ok === true && !access.data

  const response = isRefused
    ? NextResponse.rewrite(new URL(NO_ACCESS_PATH, request.url), { request })
    : NextResponse.next({ request })
  refreshed.cookies.forEach(({ name, value, options }) =>
    response.cookies.set(name, value, options)
  )
  // Cache headers that stop a CDN from caching one user's session for another.
  Object.entries(refreshed.headers).forEach(([key, value]) =>
    response.headers.set(key, value)
  )
  return response
}
