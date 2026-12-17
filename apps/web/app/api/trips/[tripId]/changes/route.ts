import { NextResponse, type NextRequest } from "next/server"

import { NOT_LOGGED_IN } from "@/lib/result"
import { getTripChanges } from "@/lib/trip-changes"

const HTTP_BAD_REQUEST = 400
const HTTP_UNAUTHORIZED = 401
const HTTP_NOT_FOUND = 404
const HTTP_ERROR = 500

// Reads the `seen` list: ids separated by commas, or null if it is not a list of change log ids.
function parseSeen(param: string | null): number[] | undefined | null {
  if (param === null) return undefined
  if (param === "") return []
  const parts = param.split(",")
  if (!parts.every((part) => /^\d+$/.test(part) && Number.isSafeInteger(Number(part)))) return null
  return parts.map(Number)
}

// GET /api/trips/<tripId>/changes?after=<cursor>&seen=<ids>: what other members changed on the trip since the
// page last checked (issue #67, US-15). An open trip page calls this every 5 seconds:
//
//   let cursor = (await (await fetch(`/api/trips/${tripId}/changes`)).json()).cursor
//   let seen = []
//   setInterval(async () => {
//     const url = `/api/trips/${tripId}/changes?after=${cursor}&seen=${seen.join(",")}`
//     const changes = await (await fetch(url)).json()
//     cursor = changes.cursor
//     seen = changes.seen ?? []
//     if (changes.items) setItems(changes.items)   // likewise expenses, members, invitations, log
//   }, 5000)
//
// `seen` is optional: it lists the ids from the previous response's `seen`. A change that commits a
// little after a newer one is still returned (see lib/trip-changes.ts); `seen` stops entries that
// were already handled from being returned again.
//
// A route handler rather than a Server Action, because Server Actions run one at a time and a
// check every 5 seconds would hold up the page's real actions.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await params
  const afterParam = request.nextUrl.searchParams.get("after")
  const after = afterParam === null ? undefined : Number(afterParam)

  if (afterParam !== null && !(/^\d+$/.test(afterParam) && Number.isSafeInteger(after))) {
    return NextResponse.json({ error: "after must be a change log id" }, { status: HTTP_BAD_REQUEST })
  }

  const seen = parseSeen(request.nextUrl.searchParams.get("seen"))
  if (seen === null) {
    return NextResponse.json({ error: "seen must be a list of change log ids" }, { status: HTTP_BAD_REQUEST })
  }

  const result = await getTripChanges(tripId, after, seen)
  if (result.ok) {
    return NextResponse.json(result.data, { headers: { "Cache-Control": "no-store" } })
  }

  const status =
    result.error === NOT_LOGGED_IN
      ? HTTP_UNAUTHORIZED
      : result.error === "Trip not found"
        ? HTTP_NOT_FOUND
        : HTTP_ERROR
  return NextResponse.json({ error: result.error }, { status })
}
