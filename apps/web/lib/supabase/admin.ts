import "server-only"
import { createClient } from "@supabase/supabase-js"

import type { Database } from "./database.types"
import { getSupabaseEnv } from "./env"

// Supabase client with the secret key, for the few things only the server may do (sending
// invitation emails). It bypasses row level security, so never import it in a Client Component.
// Returns null when SUPABASE_SECRET_KEY is not set, so features that need it can be skipped.
export function createAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY
  if (!secretKey) return null

  const { url } = getSupabaseEnv()
  return createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
