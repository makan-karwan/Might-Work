import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

import type { Database } from "./database.types"
import { getSupabaseEnv } from "./env"

// Refreshes the user's session cookie on every request so Server Components always see a valid
// session. Called from apps/web/proxy.ts. Redirecting logged-out users to the login page is left
// to T2 (US-02).
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })
  const { url, publishableKey } = getSupabaseEnv()

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        // Copy the refreshed cookies onto both the request and the response.
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        )
        // Cache headers that stop a CDN from caching one user's session for another.
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value))
      },
    },
  })

  // Do not put code between createServerClient and getUser(): getUser() is what refreshes the
  // session, and anything in between can cause users to be logged out at random.
  await supabase.auth.getUser()

  return response
}
