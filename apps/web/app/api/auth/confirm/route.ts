import type { EmailOtpType } from "@supabase/supabase-js"
import { redirect } from "next/navigation"
import type { NextRequest } from "next/server"

import { loginPath, safeNextPath } from "@/lib/paths"
import { createClient } from "@/lib/supabase/server"

// GET /api/auth/confirm: where the links in Supabase Auth emails lead (issue #63).
// Logs the person in, then sends them on to `next`. The link brings one of two things:
// - `token_hash` and `type`, when the email links straight here. For invitation emails the template
//   in the Supabase dashboard (Authentication > Emails > Invite user) must link to:
//   {{ .SiteURL }}/api/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/invitations
// - `code`, after registering: the confirmation email links to Supabase, which confirms the address
//   and then sends the person here (see register in lib/accounts.ts).
// It redirects to paths, not full addresses: behind a proxy, request.url is not the public address.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const tokenHash = params.get("token_hash")
  const type = params.get("type") as EmailOtpType | null
  const code = params.get("code")
  const nextPath = safeNextPath(params.get("next"))
  const supabase = await createClient()

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    })
    if (!error) redirect(nextPath)
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) redirect(nextPath)
  }

  // A link only works once, but someone who is still logged in can simply go on.
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (user) redirect(nextPath)

  // Anyone else logs in first, and then still goes on to `next` (US-07). A code only works in the
  // browser they registered in. Anywhere else, such as on their phone, the address is confirmed all
  // the same, so there is no error to show.
  redirect(code ? loginPath(nextPath) : `${loginPath(nextPath)}&error=link`)
}
