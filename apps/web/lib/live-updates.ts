// Shared 5-second auto-refresh polling engine and state helpers (T7, issue #25, US-15, NFR-06).
//
// All open trip pages (/trips/[tripId], /itinerary, /expenses) and overview pages (/trips,
// /invitations) use these helpers so data updates in place without reloading the page or losing
// unsaved form input.

import type { ChangeLogEntry } from "@/lib/change-log"
import type { Expense } from "@/lib/expenses"
import type { MyInvitation } from "@/lib/invitations"
import type { TripChanges } from "@/lib/trip-changes"
import type {
  TripDetails,
  TripMember,
  TripStatus,
  TripSummary,
} from "@/lib/trips"

export const LIVE_REFRESH_INTERVAL_MS = 5_000
export const MAX_LIVE_LOG_ENTRIES = 20
// How many times a page loads a list at most when the list keeps changing while it is loading.
export const MAX_LIST_LOADS = 3

const HTTP_UNAUTHORIZED = 401
const HTTP_FORBIDDEN = 403
const HTTP_NOT_FOUND = 404
const SOLO_MEMBER_COUNT = 1

export const LIVE_ACCESS_LOST_MESSAGE =
  "You no longer have access to this trip, or it was deleted."
export const LIVE_SESSION_EXPIRED_MESSAGE =
  "Your session expired. Log in again to see live updates."
export const LIVE_RECONNECTING_MESSAGE =
  "Live updates temporarily unavailable — retrying every 5 seconds."

export type LiveConnectionState =
  | { status: "live" }
  | { status: "reconnecting"; message: string }
  | { status: "stopped"; message: string }

export type TripPollOutcome =
  | { kind: "ok"; cursor: number; changes: TripChanges }
  | { kind: "retry"; message: string }
  | { kind: "stopped"; message: string }

export type MyTripsSnapshot = {
  trips: TripSummary[]
  invitations: MyInvitation[]
}

export type MyTripsPollOutcome =
  | { kind: "ok"; data: MyTripsSnapshot }
  | { kind: "retry"; message: string }
  | { kind: "stopped"; message: string }

// Merges incoming change-log entries with existing ones, newest id first, without duplicates.
export function mergeLiveLog(
  current: readonly ChangeLogEntry[],
  incoming: readonly ChangeLogEntry[] | undefined,
  maxEntries: number = MAX_LIVE_LOG_ENTRIES
): ChangeLogEntry[] {
  if (!incoming || incoming.length === 0) return [...current]

  const byId = new Map<number, ChangeLogEntry>()
  for (const entry of current) byId.set(entry.id, entry)
  for (const entry of incoming) byId.set(entry.id, entry)

  return [...byId.values()]
    .sort((first, second) => second.id - first.id)
    .slice(0, maxEntries)
}

// Inserts or replaces an expense and sorts newest date then newest timestamp first (like listExpenses).
export function upsertExpenseInList(
  current: readonly Expense[],
  saved: Expense
): Expense[] {
  const next = current.filter((expense) => expense.id !== saved.id)
  next.push(saved)
  return next.sort(
    (first, second) =>
      second.date.localeCompare(first.date) ||
      second.createdAt.localeCompare(first.createdAt)
  )
}

// Orders trip members consistently by join timestamp and id for deterministic cent splitting. The
// join time stays, because expenses are only shared between members who had joined by then.
export function sortMembersForDisplay(
  members: readonly Pick<TripMember, "id" | "name" | "joinedAt">[]
): { id: string; name: string; joinedAt: string }[] {
  return [...members]
    .sort(
      (first, second) =>
        first.joinedAt.localeCompare(second.joinedAt) ||
        first.id.localeCompare(second.id)
    )
    .map(({ id, name, joinedAt }) => ({ id, name, joinedAt }))
}

// Recomputes an upcoming trip's status badge when members join or invitations are sent live.
export function deriveLiveTripStatus(
  currentStatus: TripStatus,
  memberCount: number,
  pendingInvitationsCount?: number
): TripStatus {
  if (currentStatus === "ongoing" || currentStatus === "completed") {
    return currentStatus
  }
  if (memberCount > SOLO_MEMBER_COUNT) return "planning"
  if ((pendingInvitationsCount ?? 0) > 0 || currentStatus === "inviting") {
    return "inviting"
  }
  return "draft"
}

// Applies incoming member, invitation and item changes to a TripDetails snapshot in place.
export function applyLiveTripChanges(
  current: TripDetails,
  changes: TripChanges,
  knownPendingInvitationsCount?: number
): TripDetails {
  const nextMembers = changes.members ?? current.members
  const nextItemCount = changes.items?.length ?? current.itemCount
  const pendingCount =
    changes.invitations?.length ?? knownPendingInvitationsCount

  return {
    ...current,
    members: nextMembers,
    memberCount: nextMembers.length,
    itemCount: nextItemCount,
    status: deriveLiveTripStatus(
      current.status,
      nextMembers.length,
      pendingCount
    ),
  }
}

// Builds the URL for GET /api/trips/<tripId>/changes with an optional `after` cursor and the
// `seen` ids and `readAt` time (as `since`) from the previous response.
export function tripChangesUrl(
  tripId: string,
  cursor?: number,
  seen?: readonly number[],
  since?: number
): string {
  const base = `/api/trips/${encodeURIComponent(tripId)}/changes`
  if (cursor === undefined) return base
  const params = [`after=${cursor}`]
  if (seen !== undefined) params.push(`seen=${seen.join(",")}`)
  if (since !== undefined) params.push(`since=${since}`)
  return `${base}?${params.join("&")}`
}

// The `seen` ids of a response that are safe to send back (anything else is dropped), or undefined
// if the response has none (the first check, which only returns a cursor).
function seenIdsOf(changes: TripChanges): number[] | undefined {
  if (!Array.isArray(changes.seen)) return undefined
  return changes.seen.filter((id) => Number.isSafeInteger(id) && id >= 0)
}

// The `readAt` of a response if it is a usable time.
function readAtOf(changes: TripChanges): number | undefined {
  const { readAt } = changes
  return typeof readAt === "number" &&
    Number.isSafeInteger(readAt) &&
    readAt >= 0
    ? readAt
    : undefined
}

// Classifies terminal HTTP auth/access statuses that should stop polling.
function stoppedMessageForStatus(status: number): string | null {
  if (status === HTTP_UNAUTHORIZED) return LIVE_SESSION_EXPIRED_MESSAGE
  if (status === HTTP_FORBIDDEN || status === HTTP_NOT_FOUND) {
    return LIVE_ACCESS_LOST_MESSAGE
  }
  return null
}

// Checks whether a parsed JSON payload has a valid non-negative integer cursor.
function hasValidCursor(payload: unknown): payload is TripChanges {
  if (!payload || typeof payload !== "object") return false
  const cursor = (payload as { cursor?: unknown }).cursor
  return (
    typeof cursor === "number" && Number.isSafeInteger(cursor) && cursor >= 0
  )
}

// Performs a single non-cached poll of GET /api/trips/<tripId>/changes. `seen` and `since` are the
// `seen` and `readAt` of the previous response, so changes that were already handled are not
// reported again and a change that committed late is still found.
export async function pollTripChangesOnce(
  tripId: string,
  cursor: number | undefined,
  fetchImpl: typeof fetch = fetch,
  seen?: readonly number[],
  since?: number
): Promise<TripPollOutcome> {
  try {
    const response = await fetchImpl(
      tripChangesUrl(tripId, cursor, seen, since),
      {
        cache: "no-store",
      }
    )

    const stoppedMessage = stoppedMessageForStatus(response.status)
    if (stoppedMessage) return { kind: "stopped", message: stoppedMessage }
    if (!response.ok) {
      return { kind: "retry", message: LIVE_RECONNECTING_MESSAGE }
    }

    const payload: unknown = await response.json()
    if (!hasValidCursor(payload)) {
      return { kind: "retry", message: LIVE_RECONNECTING_MESSAGE }
    }

    const nextCursor = Math.max(cursor ?? 0, payload.cursor)
    return {
      kind: "ok",
      cursor: nextCursor,
      changes: { ...payload, cursor: nextCursor },
    }
  } catch {
    return { kind: "retry", message: LIVE_RECONNECTING_MESSAGE }
  }
}

// Performs a single non-cached poll of GET /api/my-trips for /trips and /invitations.
export async function pollMyTripsOnce(
  fetchImpl: typeof fetch = fetch
): Promise<MyTripsPollOutcome> {
  try {
    const response = await fetchImpl("/api/my-trips", { cache: "no-store" })
    if (response.status === HTTP_UNAUTHORIZED) {
      return { kind: "stopped", message: LIVE_SESSION_EXPIRED_MESSAGE }
    }
    if (!response.ok) {
      return { kind: "retry", message: LIVE_RECONNECTING_MESSAGE }
    }

    const payload = (await response.json()) as Partial<MyTripsSnapshot>
    if (
      !Array.isArray(payload?.trips) ||
      !Array.isArray(payload?.invitations)
    ) {
      return { kind: "retry", message: LIVE_RECONNECTING_MESSAGE }
    }

    return {
      kind: "ok",
      data: { trips: payload.trips, invitations: payload.invitations },
    }
  } catch {
    return { kind: "retry", message: LIVE_RECONNECTING_MESSAGE }
  }
}

// What to do after a poll: wait for the interval, poll again at once, or stop for good.
type NextPoll = "wait" | "now" | "stop"

type PollChainOptions<Outcome> = {
  intervalMs: number
  startNow: boolean
  poll: () => Promise<Outcome>
  onOutcome: (outcome: Outcome) => NextPoll
}

// False where there is no document (the server and the node tests).
function isTabHidden(): boolean {
  return (
    typeof document !== "undefined" && document.visibilityState === "hidden"
  )
}

// Polls every `intervalMs`, one poll at a time. Pauses while the tab is hidden and polls right away
// when it becomes visible again. Returns a cleanup function to stop it.
function startPollChain<Outcome>({
  intervalMs,
  startNow,
  poll,
  onOutcome,
}: PollChainOptions<Outcome>): () => void {
  let active = true
  let polling = false
  // Set when the tab becomes visible during a poll: that poll may have read its data long ago.
  let pollAgain = false
  let timer: ReturnType<typeof setTimeout> | undefined

  // Plans the next poll, but not in a hidden tab: there handleVisibilityChange starts it.
  function scheduleNext(delayMs: number) {
    if (isTabHidden()) return
    timer = setTimeout(() => {
      void tick()
    }, delayMs)
  }

  async function tick() {
    polling = true
    pollAgain = false
    const outcome = await poll()
    polling = false
    if (!active) return

    const next = onOutcome(outcome)
    if (next === "stop") {
      stop()
      return
    }
    scheduleNext(next === "now" || pollAgain ? 0 : intervalMs)
  }

  function handleVisibilityChange() {
    clearTimeout(timer)
    if (isTabHidden()) return
    if (polling) {
      pollAgain = true
      return
    }
    void tick()
  }

  function stop() {
    active = false
    clearTimeout(timer)
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange)
  }
  if (startNow) {
    void tick()
  } else {
    scheduleNext(intervalMs)
  }

  return stop
}

export type TripPollerOptions = {
  tripId: string
  initialCursor?: number
  intervalMs?: number
  fetchImpl?: typeof fetch
  // How many of the member's own changes the page has shown so far.
  localChangeCount?: () => number
  onChanges: (changes: TripChanges) => void
  onStateChange?: (state: LiveConnectionState) => void
}

// Starts a chained 5-second poller for one trip; returns a cleanup function to stop it.
export function startTripChangesPoller({
  tripId,
  initialCursor,
  intervalMs = LIVE_REFRESH_INTERVAL_MS,
  fetchImpl = fetch,
  localChangeCount = () => 0,
  onChanges,
  onStateChange,
}: TripPollerOptions): () => void {
  let cursor = initialCursor
  // What the last response said was handled (undefined before the first one that has it); sent
  // back so those entries are not reported again and the server knows how far back to look.
  let seen: number[] | undefined
  let since: number | undefined
  let localChangesAtStart = 0

  function poll() {
    localChangesAtStart = localChangeCount()
    return pollTripChangesOnce(tripId, cursor, fetchImpl, seen, since)
  }

  function handleOutcome(outcome: TripPollOutcome): NextPoll {
    if (outcome.kind === "stopped") {
      onStateChange?.({ status: "stopped", message: outcome.message })
      return "stop"
    }

    if (outcome.kind === "retry") {
      onStateChange?.({ status: "reconnecting", message: outcome.message })
      return "wait"
    }

    onStateChange?.({ status: "live" })
    const hadCursor = cursor !== undefined
    // The member changed something after this poll started, so its lists may have been read before
    // that change was saved and would undo it on the page (issue #119). Keep the cursor, `seen` and
    // `since` as they were: the next poll then reports everything in this response again.
    if (hadCursor && localChangeCount() !== localChangesAtStart) return "now"

    cursor = outcome.cursor
    seen = seenIdsOf(outcome.changes)
    since = readAtOf(outcome.changes)
    if (hadCursor) onChanges(outcome.changes)
    return "wait"
  }

  return startPollChain({
    intervalMs,
    // Acquire the starting cursor right away when SSR did not supply one; otherwise wait 5 seconds.
    // Also in a hidden tab, because changes made before the starting cursor are never reported.
    startNow: initialCursor === undefined,
    poll,
    onOutcome: handleOutcome,
  })
}

export type MyTripsPollerOptions = {
  intervalMs?: number
  fetchImpl?: typeof fetch
  onSnapshot: (snapshot: MyTripsSnapshot) => void
  onStateChange?: (state: LiveConnectionState) => void
}

// Starts a chained 5-second poller for /trips and /invitations; returns a cleanup function.
export function startMyTripsPoller({
  intervalMs = LIVE_REFRESH_INTERVAL_MS,
  fetchImpl = fetch,
  onSnapshot,
  onStateChange,
}: MyTripsPollerOptions): () => void {
  function handleOutcome(outcome: MyTripsPollOutcome): NextPoll {
    if (outcome.kind === "stopped") {
      onStateChange?.({ status: "stopped", message: outcome.message })
      return "stop"
    }

    if (outcome.kind === "retry") {
      onStateChange?.({ status: "reconnecting", message: outcome.message })
      return "wait"
    }

    onStateChange?.({ status: "live" })
    onSnapshot(outcome.data)
    return "wait"
  }

  return startPollChain({
    intervalMs,
    startNow: false,
    poll: () => pollMyTripsOnce(fetchImpl),
    onOutcome: handleOutcome,
  })
}
