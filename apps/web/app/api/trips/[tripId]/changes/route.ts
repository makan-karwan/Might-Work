import { NextResponse, type NextRequest } from "next/server"

import { NOT_LOGGED_IN } from "@/lib/result"
import { getTripChanges } from "@/lib/trip-changes"

const HTTP_BAD_REQUEST = 400
const HTTP_UNAUTHORIZED = 401
const HTTP_NOT_FOUND = 404
const HTTP_ERROR = 500

// GET /api/trips/<tripId>/changes?after=<cursor>: what other members changed on the trip since the
// page last checked (issue #67, US-15). An open trip page calls this every 5 seconds:
//
//   let cursor = (await (await fetch(`/api/trips/${tripId}/changes`)).json()).cursor
//   setInterval(async () => {
//     const changes = await (await fetch(`/api/trips/${tripId}/changes?after=${cursor}`)).json()
//     cursor = changes.cursor
//     if (changes.items) setItems(changes.items)   // likewise expenses, members, invitations, log
//   }, 5000)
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

  const result = await getTripChanges(tripId, after)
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
