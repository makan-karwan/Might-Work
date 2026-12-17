import { NextResponse } from "next/server"

import { createClient } from "@/lib/supabase/server"

const HTTP_SERVICE_UNAVAILABLE = 503

// GET /api/health: checks that the app can reach the database (milestone M1).
export async function GET() {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.rpc("health_check")

    if (error || data !== true) {
      // The details go to the server log: this route is public, so it only returns fixed values.
      console.error(
        "Health check failed:",
        error ?? `unexpected answer: ${String(data)}`
      )
      return unavailable()
    }

    return NextResponse.json({ status: "ok", database: "connected" })
  } catch (error) {
    console.error("Health check failed:", error)
    return unavailable()
  }
}

// The same fixed answer for every kind of failure, so nothing about the setup leaks.
function unavailable() {
  return NextResponse.json(
    { status: "error", database: "unavailable" },
    { status: HTTP_SERVICE_UNAVAILABLE }
  )
}
