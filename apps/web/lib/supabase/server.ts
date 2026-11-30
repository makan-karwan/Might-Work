import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"

import type { Database } from "./database.types"
import { getSupabaseEnv } from "./env"

// Supabase client for Server Components, Server Actions and Route Handlers.
// It acts as the logged-in user (read from the session cookie), so row level security applies.
export async function createClient() {
  const cookieStore = await cookies()
  const { url, publishableKey } = getSupabaseEnv()

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        } catch {
          // Server Components cannot set cookies. This is safe to ignore because
          // proxy.ts refreshes the session on every request.
        }
      },
    },
  })
}
