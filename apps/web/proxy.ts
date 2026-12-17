import type { NextRequest } from "next/server"

import { updateSession } from "@/lib/supabase/proxy"

// Next.js 16 Proxy (formerly Middleware): runs before every matched request.
export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  // Skip static files and images; they never need the session.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
