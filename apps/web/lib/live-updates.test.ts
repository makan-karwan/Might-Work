import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ChangeLogEntry } from "@/lib/change-log"
import type { Expense } from "@/lib/expenses"

import {
  LIVE_ACCESS_LOST_MESSAGE,
  LIVE_RECONNECTING_MESSAGE,
  LIVE_REFRESH_INTERVAL_MS,
  LIVE_SESSION_EXPIRED_MESSAGE,
  applyLiveTripChanges,
  deriveLiveTripStatus,
  mergeLiveLog,
  pollMyTripsOnce,
  pollTripChangesOnce,
  sortMembersForDisplay,
  startMyTripsPoller,
  startTripChangesPoller,
  tripChangesUrl,
  upsertExpenseInList,
} from "./live-updates"

const TRIP_ID = "10000000-0000-0000-0000-000000000001"

function makeEntry(id: number, summary = `change ${id}`): ChangeLogEntry {
  return {
    id,
    action: "item_added",
    summary,
    itemId: null,
    itemTitle: "Museum",
    userName: "Alice",
    createdAt: "2026-12-16T10:00:00Z",
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// Stands in for the browser's document, which node tests do not have, so a test can hide the tab.
class FakeDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible"

  show(visibilityState: DocumentVisibilityState) {
    this.visibilityState = visibilityState
    this.dispatchEvent(new Event("visibilitychange"))
  }
}

// Installs a FakeDocument whose tab starts out visible or hidden.
function stubDocument(
  visibilityState: DocumentVisibilityState = "visible"
): FakeDocument {
  const fakeDocument = new FakeDocument()
  fakeDocument.visibilityState = visibilityState
  vi.stubGlobal("document", fakeDocument)
  return fakeDocument
}

// A fetch whose requests stay open until the test answers them, in the order they were sent.
function openFetch() {
  const open: ((response: Response) => void)[] = []
  const fetchMock = vi.fn<typeof fetch>(
    () => new Promise<Response>((resolve) => open.push(resolve))
  )
  async function answer(body: unknown, status = 200) {
    open.shift()?.(jsonResponse(body, status))
    await vi.advanceTimersByTimeAsync(0)
  }
  return { fetchMock, answer }
}

describe("mergeLiveLog", () => {
  it("keeps existing entries when incoming is empty or undefined", () => {
    const existing = [makeEntry(2), makeEntry(1)]
    expect(mergeLiveLog(existing, undefined)).toEqual(existing)
    expect(mergeLiveLog(existing, [])).toEqual(existing)
  })

  it("deduplicates by id, sorts newest first and caps length", () => {
    const existing = [makeEntry(2, "old 2"), makeEntry(1)]
    const incoming = [makeEntry(4), makeEntry(2, "updated 2"), makeEntry(3)]

    expect(mergeLiveLog(existing, incoming, 3)).toEqual([
      makeEntry(4),
      makeEntry(3),
      makeEntry(2, "updated 2"),
    ])
  })
})

describe("upsertExpenseInList, sortMembersForDisplay and deriveLiveTripStatus", () => {
  it("inserts or replaces an expense and orders by newest date then createdAt", () => {
    const base: Expense = {
      id: "e1",
      tripId: TRIP_ID,
      description: "Lunch",
      amount: 20,
      payerId: "a",
      paidBy: { id: "a", name: "Alice" },
      date: "2026-12-20",
      createdAt: "2026-12-20T12:00:00Z",
    }
    const sameDayLater: Expense = {
      ...base,
      id: "e2",
      description: "Dinner",
      createdAt: "2026-12-20T19:00:00Z",
    }
    const nextDay: Expense = {
      ...base,
      id: "e3",
      description: "Taxi",
      date: "2026-12-21",
      createdAt: "2026-12-21T08:00:00Z",
    }

    const added = upsertExpenseInList([base, sameDayLater], nextDay)
    expect(added.map((expense) => expense.id)).toEqual(["e3", "e2", "e1"])

    const replaced = upsertExpenseInList(added, {
      ...base,
      description: "Updated lunch",
    })
    expect(replaced.map((expense) => expense.description)).toEqual([
      "Taxi",
      "Dinner",
      "Updated lunch",
    ])
  })

  it("sorts members by joinedAt then id and strips extra fields", () => {
    expect(
      sortMembersForDisplay([
        { id: "c", name: "Carol", joinedAt: "2026-12-01T10:00:00Z" },
        { id: "a", name: "Alice", joinedAt: "2026-12-01T09:00:00Z" },
        { id: "b", name: "Bob", joinedAt: "2026-12-01T10:00:00Z" },
      ])
    ).toEqual([
      { id: "a", name: "Alice", joinedAt: "2026-12-01T09:00:00Z" },
      { id: "b", name: "Bob", joinedAt: "2026-12-01T10:00:00Z" },
      { id: "c", name: "Carol", joinedAt: "2026-12-01T10:00:00Z" },
    ])
  })

  it.each([
    ["ongoing", 1, 0, "ongoing"],
    ["completed", 3, 2, "completed"],
    ["draft", 2, 0, "planning"],
    ["inviting", 3, 1, "planning"],
    ["draft", 1, 1, "inviting"],
    ["inviting", 1, 0, "inviting"],
    ["draft", 1, undefined, "draft"],
  ] as const)(
    "derives status from (%s, members=%i, pending=%s) -> %s",
    (current, members, pending, expected) => {
      expect(deriveLiveTripStatus(current, members, pending)).toBe(expected)
    }
  )
  it("applies live member, invitation and item changes to a TripDetails snapshot", () => {
    const baseTrip = {
      id: TRIP_ID,
      title: "Spring break",
      city: "Paris",
      country: "France",
      imageUrl: null,
      imageCredit: null,
      imageSourceUrl: null,
      startDate: "2027-04-01",
      endDate: "2027-04-03",
      status: "draft" as const,
      organizerId: "a",
      memberCount: 1,
      itemCount: 0,
      members: [
        {
          id: "a",
          name: "Alice",
          email: "a@example.test",
          role: "organizer" as const,
          joinedAt: "2026-12-01T09:00:00Z",
        },
      ],
    }

    const withInvite = applyLiveTripChanges(
      baseTrip,
      {
        cursor: 2,
        invitations: [
          {
            id: "inv-1",
            email: "b@example.test",
            invitedByName: "Alice",
            sentAt: "2026-12-01T10:00:00Z",
          },
        ],
      },
      undefined
    )
    expect(withInvite.status).toBe("inviting")
    expect(withInvite.itemCount).toBe(0)

    const withMemberAndItems = applyLiveTripChanges(
      withInvite,
      {
        cursor: 3,
        members: [
          ...baseTrip.members,
          {
            id: "b",
            name: "Bob",
            email: "b@example.test",
            role: "member",
            joinedAt: "2026-12-01T11:00:00Z",
          },
        ],
        items: [
          {
            id: "item-1",
            tripId: TRIP_ID,
            kind: "activity",
            title: "Louvre",
            date: "2027-04-01",
            checkOutDate: null,
            startTime: "10:00",
            endTime: "12:00",
            location: null,
            note: null,
            url: null,
            transportMode: null,
            from: null,
            to: null,
            addedBy: { id: "a", name: "Alice" },
            createdAt: "2026-12-01T11:05:00Z",
            updatedAt: "2026-12-01T11:05:00Z",
          },
        ],
      },
      1
    )
    expect(withMemberAndItems.memberCount).toBe(2)
    expect(withMemberAndItems.itemCount).toBe(1)
    expect(withMemberAndItems.status).toBe("planning")
  })
})

describe("tripChangesUrl and pollTripChangesOnce", () => {
  it("builds URLs with and without an after cursor", () => {
    expect(tripChangesUrl("trip/1")).toBe("/api/trips/trip%2F1/changes")
    expect(tripChangesUrl(TRIP_ID, 42)).toBe(
      `/api/trips/${TRIP_ID}/changes?after=42`
    )
    // An empty list is sent: it says the page has handled nothing, unlike no list at all.
    expect(tripChangesUrl(TRIP_ID, 42, [])).toBe(
      `/api/trips/${TRIP_ID}/changes?after=42&seen=`
    )
    expect(tripChangesUrl(TRIP_ID, 42, [40, 42], 1781690400000)).toBe(
      `/api/trips/${TRIP_ID}/changes?after=42&seen=40,42&since=1781690400000`
    )
    expect(tripChangesUrl(TRIP_ID, 42, undefined, 5)).toBe(
      `/api/trips/${TRIP_ID}/changes?after=42&since=5`
    )
  })

  it("sends the handled ids back with the cursor", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ cursor: 42, seen: [41, 42] }))

    await pollTripChangesOnce(TRIP_ID, 42, fetchMock, [41, 42], 1781690400000)

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/trips/${TRIP_ID}/changes?after=42&seen=41,42&since=1781690400000`,
      { cache: "no-store" }
    )
  })

  it("returns monotonic cursor updates on valid responses", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ cursor: 12, items: [] }))
      .mockResolvedValueOnce(jsonResponse({ cursor: 9 }))

    const first = await pollTripChangesOnce(TRIP_ID, undefined, fetchMock)
    expect(first).toEqual({
      kind: "ok",
      cursor: 12,
      changes: { cursor: 12, items: [] },
    })
    expect(fetchMock).toHaveBeenCalledWith(`/api/trips/${TRIP_ID}/changes`, {
      cache: "no-store",
    })

    // Never lets cursor move backwards if an out-of-order response arrives.
    const second = await pollTripChangesOnce(TRIP_ID, 12, fetchMock)
    expect(second).toEqual({
      kind: "ok",
      cursor: 12,
      changes: { cursor: 12 },
    })
  })

  it.each([
    [401, LIVE_SESSION_EXPIRED_MESSAGE],
    [403, LIVE_ACCESS_LOST_MESSAGE],
    [404, LIVE_ACCESS_LOST_MESSAGE],
  ])("stops polling on HTTP %i", async (status, message) => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "denied" }, status))

    expect(await pollTripChangesOnce(TRIP_ID, 5, fetchMock)).toEqual({
      kind: "stopped",
      message,
    })
  })

  it.each([
    [() => Promise.resolve(jsonResponse({ error: "boom" }, 500))],
    [() => Promise.resolve(jsonResponse(null, 200))],
    [() => Promise.resolve(jsonResponse({ cursor: -1 }, 200))],
    [() => Promise.resolve(jsonResponse({ cursor: "12" }, 200))],
    [() => Promise.reject(new Error("offline"))],
  ])("asks to retry on transient or malformed response %#", async (factory) => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementationOnce(factory)

    expect(await pollTripChangesOnce(TRIP_ID, 5, fetchMock)).toEqual({
      kind: "retry",
      message: LIVE_RECONNECTING_MESSAGE,
    })
  })
})

describe("pollMyTripsOnce", () => {
  it("returns trips and invitations on 200 and handles 401, 500, bad JSON and offline", async () => {
    const okFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ trips: [], invitations: [] }))
    expect(await pollMyTripsOnce(okFetch)).toEqual({
      kind: "ok",
      data: { trips: [], invitations: [] },
    })

    const unauthFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "login" }, 401))
    expect(await pollMyTripsOnce(unauthFetch)).toEqual({
      kind: "stopped",
      message: LIVE_SESSION_EXPIRED_MESSAGE,
    })

    for (const impl of [
      () => Promise.resolve(jsonResponse({ error: "fail" }, 500)),
      () => Promise.resolve(jsonResponse({ trips: "bad" }, 200)),
      () => Promise.reject(new Error("offline")),
    ]) {
      const badFetch = vi.fn<typeof fetch>().mockImplementationOnce(impl)
      expect(await pollMyTripsOnce(badFetch)).toEqual({
        kind: "retry",
        message: LIVE_RECONNECTING_MESSAGE,
      })
    }
  })
})

describe("startTripChangesPoller", () => {
  it("acquires an initial cursor immediately when missing, then polls every 5 seconds", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ cursor: 10 }))
      .mockResolvedValueOnce(jsonResponse({ error: "temp" }, 500))
      .mockResolvedValueOnce(jsonResponse({ cursor: 11, log: [makeEntry(11)] }))
      .mockResolvedValueOnce(jsonResponse({ error: "gone" }, 404))

    const onChanges = vi.fn()
    const states: string[] = []

    const stop = startTripChangesPoller({
      tripId: TRIP_ID,
      fetchImpl: fetchMock,
      onChanges,
      onStateChange: (state) => states.push(state.status),
    })

    // Initial cursor fetch runs immediately and does not emit false "changes".
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(onChanges).not.toHaveBeenCalled()

    // First 5s tick fails transiently -> reconnecting.
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    expect(states).toContain("reconnecting")

    // Next 5s tick succeeds -> emits changes and recovers to live.
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    expect(onChanges).toHaveBeenCalledWith({
      cursor: 11,
      log: [makeEntry(11)],
    })

    // Next 5s tick gets 404 -> stops permanently.
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    expect(states[states.length - 1]).toBe("stopped")

    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS * 2)
    expect(fetchMock).toHaveBeenCalledTimes(4)
    stop()
  })

  it("sends back what it has handled, and drops invalid values", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({ cursor: 42, seen: [40, 42, -1, 1.5], readAt: 1000 })
      )
      .mockResolvedValueOnce(
        jsonResponse({ cursor: 42, seen: [42], readAt: -5 })
      )
      .mockResolvedValueOnce(
        jsonResponse({ cursor: 42, seen: "oops", readAt: "now" })
      )
      .mockResolvedValueOnce(jsonResponse({ cursor: 42 }))

    const stop = startTripChangesPoller({
      tripId: TRIP_ID,
      initialCursor: 42,
      fetchImpl: fetchMock,
      onChanges: vi.fn(),
    })
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS * 4)
    stop()

    const urls = fetchMock.mock.calls.map(([url]) => url)
    expect(urls).toEqual([
      // The first check has nothing to send back yet.
      `/api/trips/${TRIP_ID}/changes?after=42`,
      `/api/trips/${TRIP_ID}/changes?after=42&seen=40,42&since=1000`,
      `/api/trips/${TRIP_ID}/changes?after=42&seen=42`,
      `/api/trips/${TRIP_ID}/changes?after=42`,
    ])
  })

  it("keeps what it has handled across a failed check, so a long gap is still covered", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({ cursor: 42, seen: [42], readAt: 1000 })
      )
      .mockResolvedValueOnce(jsonResponse({ error: "temp" }, 500))
      .mockResolvedValueOnce(
        jsonResponse({ cursor: 42, seen: [42, 41], readAt: 90000 })
      )

    const stop = startTripChangesPoller({
      tripId: TRIP_ID,
      initialCursor: 42,
      fetchImpl: fetchMock,
      onChanges: vi.fn(),
    })
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS * 3)
    stop()

    expect(fetchMock.mock.calls.map(([url]) => url).slice(1)).toEqual([
      `/api/trips/${TRIP_ID}/changes?after=42&seen=42&since=1000`,
      `/api/trips/${TRIP_ID}/changes?after=42&seen=42&since=1000`,
    ])
  })

  it("waits 5 seconds when initialCursor is provided and ignores in-flight responses after stop", async () => {
    let resolveFetch!: (value: Response) => void
    const fetchMock = vi.fn<typeof fetch>().mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve
        })
    )
    const onChanges = vi.fn()

    // Stop while a scheduled timer exists.
    const stopScheduled = startTripChangesPoller({
      tripId: TRIP_ID,
      initialCursor: 5,
      fetchImpl: fetchMock,
      onChanges,
    })
    stopScheduled()
    expect(fetchMock).not.toHaveBeenCalled()

    // Stop while a request is in flight (before next timer is scheduled).
    const stopInFlight = startTripChangesPoller({
      tripId: TRIP_ID,
      fetchImpl: fetchMock,
      onChanges,
    })
    stopInFlight()
    resolveFetch(jsonResponse({ cursor: 6 }))
    await vi.advanceTimersByTimeAsync(0)
    expect(onChanges).not.toHaveBeenCalled()
  })

  it("ignores a response that started before the member's last change, and asks again at once", async () => {
    const { fetchMock, answer } = openFetch()
    const onChanges = vi.fn()
    let localChanges = 0

    const stop = startTripChangesPoller({
      tripId: TRIP_ID,
      initialCursor: 42,
      fetchImpl: fetchMock,
      localChangeCount: () => localChanges,
      onChanges,
    })
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    await answer({ cursor: 42, seen: [42], readAt: 1000 })
    expect(onChanges).toHaveBeenCalledTimes(1)

    // The member saves something while the second poll is on its way.
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    localChanges += 1
    await answer({ cursor: 43, seen: [42, 43], readAt: 6000, items: [] })
    expect(onChanges).toHaveBeenCalledTimes(1)

    // The next poll does not wait, and asks for everything the ignored response had in it.
    expect(fetchMock).toHaveBeenCalledTimes(3)
    const urls = fetchMock.mock.calls.map(([url]) => url)
    expect(urls[1]).toBe(
      `/api/trips/${TRIP_ID}/changes?after=42&seen=42&since=1000`
    )
    expect(urls[2]).toBe(urls[1])

    // It started after the change, so its lists are shown and polling goes on as usual.
    const entries = { log: [makeEntry(44), makeEntry(43)] }
    await answer({ cursor: 44, seen: [43, 44], readAt: 6100, ...entries })
    expect(onChanges).toHaveBeenLastCalledWith(
      expect.objectContaining({ cursor: 44, ...entries })
    )
    expect(fetchMock).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    expect(fetchMock.mock.lastCall?.[0]).toBe(
      `/api/trips/${TRIP_ID}/changes?after=44&seen=43,44&since=6100`
    )
    stop()
  })

  it("keeps the first cursor even if the member changed something meanwhile", async () => {
    const { fetchMock, answer } = openFetch()
    let localChanges = 0
    const stop = startTripChangesPoller({
      tripId: TRIP_ID,
      fetchImpl: fetchMock,
      localChangeCount: () => localChanges,
      onChanges: vi.fn(),
    })

    // It brings no lists, and a later first cursor would skip other members' changes before it.
    localChanges += 1
    await answer({ cursor: 10 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    expect(fetchMock.mock.lastCall?.[0]).toBe(
      `/api/trips/${TRIP_ID}/changes?after=10`
    )
    stop()
  })

  it("gets the first cursor in a hidden tab too, then waits until the tab is visible", async () => {
    const fakeDocument = stubDocument("hidden")
    const { fetchMock, answer } = openFetch()
    const stop = startTripChangesPoller({
      tripId: TRIP_ID,
      fetchImpl: fetchMock,
      onChanges: vi.fn(),
    })

    await answer({ cursor: 10 })
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS * 10)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    fakeDocument.show("visible")
    expect(fetchMock.mock.lastCall?.[0]).toBe(
      `/api/trips/${TRIP_ID}/changes?after=10`
    )
    stop()
  })

  it("polls with default globals when fetchImpl is omitted", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ cursor: 1 }))
    const stop = startTripChangesPoller({
      tripId: TRIP_ID,
      initialCursor: 1,
      onChanges: vi.fn(),
    })
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    expect(spy).toHaveBeenCalledOnce()
    stop()
  })
})

describe("startMyTripsPoller", () => {
  it("polls /api/my-trips every 5 seconds, retries transient errors and stops on 401", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "temp" }, 500))
      .mockResolvedValueOnce(jsonResponse({ trips: [], invitations: [] }))
      .mockResolvedValueOnce(jsonResponse({ error: "unauth" }, 401))

    const onSnapshot = vi.fn()
    const states: string[] = []

    const stop = startMyTripsPoller({
      fetchImpl: fetchMock,
      onSnapshot,
      onStateChange: (state) => states.push(state.status),
    })

    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    expect(states).toEqual(["reconnecting"])

    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    expect(onSnapshot).toHaveBeenCalledWith({ trips: [], invitations: [] })

    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    expect(states[states.length - 1]).toBe("stopped")
    stop()
  })

  it("cancels scheduled timers and ignores responses arriving after stop", async () => {
    let resolveFetch!: (value: Response) => void
    const fetchMock = vi.fn<typeof fetch>().mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve
        })
    )
    const onSnapshot = vi.fn()

    const stop = startMyTripsPoller({ fetchImpl: fetchMock, onSnapshot })
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    stop()
    resolveFetch(jsonResponse({ trips: [], invitations: [] }))
    await vi.advanceTimersByTimeAsync(0)
    expect(onSnapshot).not.toHaveBeenCalled()

    // Also cover default fetchImpl parameter + cancelling a pending timer before first tick.
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ trips: [], invitations: [] }))
    const stopBeforeTick = startMyTripsPoller({ onSnapshot })
    stopBeforeTick()
    expect(spy).not.toHaveBeenCalled()
  })
})

// Starts each kind of poller with a 5-second wait before its first poll.
const POLLERS = [
  [
    "startTripChangesPoller",
    { cursor: 1 },
    (fetchImpl: typeof fetch, onStateChange?: () => void) =>
      startTripChangesPoller({
        tripId: TRIP_ID,
        initialCursor: 1,
        fetchImpl,
        onChanges: vi.fn(),
        onStateChange,
      }),
  ],
  [
    "startMyTripsPoller",
    { trips: [], invitations: [] },
    (fetchImpl: typeof fetch, onStateChange?: () => void) =>
      startMyTripsPoller({ fetchImpl, onSnapshot: vi.fn(), onStateChange }),
  ],
] as const

describe.each(POLLERS)("%s in a hidden tab", (_name, body, start) => {
  it("pauses, then polls right away and every 5 seconds once the tab is visible", async () => {
    const fakeDocument = stubDocument()
    const { fetchMock, answer } = openFetch()
    const stop = start(fetchMock)
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    await answer(body)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    fakeDocument.show("hidden")
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS * 10)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    fakeDocument.show("visible")
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await answer(body)
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS - 1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    stop()
  })

  it("does not poll in a tab that was opened in the background", async () => {
    const fakeDocument = stubDocument("hidden")
    const { fetchMock } = openFetch()
    const stop = start(fetchMock)
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS * 10)
    expect(fetchMock).not.toHaveBeenCalled()

    fakeDocument.show("visible")
    expect(fetchMock).toHaveBeenCalledTimes(1)
    stop()
  })

  it("does not plan another poll when a poll ends after the tab was hidden", async () => {
    const fakeDocument = stubDocument()
    const { fetchMock, answer } = openFetch()
    const stop = start(fetchMock)
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    fakeDocument.show("hidden")
    await answer(body)

    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS * 10)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    stop()
  })

  it("never has two polls going when the tab is hidden and shown during a poll", async () => {
    const fakeDocument = stubDocument()
    const { fetchMock, answer } = openFetch()
    const stop = start(fetchMock)
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    for (let round = 0; round < 3; round += 1) {
      fakeDocument.show("hidden")
      fakeDocument.show("visible")
    }
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS * 2)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // That poll may hold old data, so one more follows at once. After that: every 5 seconds.
    await answer(body)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await answer(body)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    stop()
  })

  it.each([
    ["the page is closed", (stop: () => void) => stop()],
    ["the session has expired", () => {}],
  ])("does not start again after %s", async (_case, close) => {
    const fakeDocument = stubDocument()
    const removeListener = vi.spyOn(fakeDocument, "removeEventListener")
    const { fetchMock, answer } = openFetch()
    const onStateChange = vi.fn()
    const stop = start(fetchMock, onStateChange)
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS)
    close(stop)
    await answer({ error: "Log in first." }, 401)

    fakeDocument.show("hidden")
    fakeDocument.show("visible")
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_INTERVAL_MS * 2)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(removeListener).toHaveBeenCalledWith(
      "visibilitychange",
      expect.any(Function)
    )
  })
})
