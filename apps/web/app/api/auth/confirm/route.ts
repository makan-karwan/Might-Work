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

  const destination = sameSiteUrl(params.get("next"), request.url)

  if (tokenHash && type) {
    const supabase = await createClient()
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    })
    if (!error) return NextResponse.redirect(destination)
  }

  return NextResponse.redirect(new URL("/accounts?error=link", request.url))
}

// The URL of `next` if it is on this site, otherwise the home page, so the link in an email cannot
// send people somewhere else. Origins are compared after parsing because browsers read
// "/\evil.test" as "//evil.test".
function sameSiteUrl(next: string | null, requestUrl: string): URL {
  const home = new URL("/", requestUrl)
  try {
    const url = new URL(next ?? "/", requestUrl)
    return url.origin === home.origin ? url : home
  } catch {
    return home
  }
}
