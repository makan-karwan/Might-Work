import { NextResponse } from "next/server"

import { createClient } from "@/lib/supabase/server"

const HTTP_SERVICE_UNAVAILABLE = 503

// GET /api/health: checks that the app can reach the database (milestone M1).
export async function GET() {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.rpc("health_check")

    if (error || data !== true) {
      return NextResponse.json(
        { status: "error", database: error?.message ?? "Unexpected response" },
        { status: HTTP_SERVICE_UNAVAILABLE }
      )
    }

    return NextResponse.json({ status: "ok", database: "connected" })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json(
      { status: "error", database: message },
      { status: HTTP_SERVICE_UNAVAILABLE }
    )
  }
}
