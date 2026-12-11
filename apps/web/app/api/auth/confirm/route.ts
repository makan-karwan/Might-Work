import type { EmailOtpType } from "@supabase/supabase-js"
import { NextResponse, type NextRequest } from "next/server"

import { createClient } from "@/lib/supabase/server"

// GET /api/auth/confirm: where the links in Supabase Auth emails lead (issue #63).
// Logs the person in from the emailed token, then sends them on to `next`. For invitation emails
// the template in the Supabase dashboard (Authentication > Emails > Invite user) must link to:
//   {{ .SiteURL }}/api/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/invitations
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const tokenHash = params.get("token_hash")
  const type = params.get("type") as EmailOtpType | null

  // Only follow paths on this site, so the link cannot send people somewhere else.
  const next = params.get("next") ?? "/"
  const destination = next.startsWith("/") && !next.startsWith("//") ? next : "/"

  if (tokenHash && type) {
    const supabase = await createClient()
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    if (!error) return NextResponse.redirect(new URL(destination, request.url))
  }

  return NextResponse.redirect(new URL("/accounts?error=link", request.url))
}
