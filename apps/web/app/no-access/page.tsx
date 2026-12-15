import { forbidden } from "next/navigation"

// Shown in place of a trip page to someone who is not on the trip (see lib/supabase/proxy.ts). It
// has no loading state, so nothing is sent before the HTTP 403 status is set.
export default function NoAccessPage() {
  forbidden()
}
