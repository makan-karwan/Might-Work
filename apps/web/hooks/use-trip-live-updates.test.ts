// @vitest-environment happy-dom
import { createElement, useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MAX_LIST_LOADS } from "@/lib/live-updates"
import { SOMETHING_WENT_WRONG, success, type Result } from "@/lib/result"
import {
  openCall,
  press,
  renderLivePage,
  waitFor,
} from "@/lib/testing/live-page"

import { useTripLiveUpdates } from "./use-trip-live-updates"

const CURSOR = 7
const load = vi.fn<() => Promise<Result<string>>>()

// A page with a button that loads something without saying which list it is.
function LoadPage() {
  const [shown, setShown] = useState("")
  const { loadLatest } = useTripLiveUpdates({
    tripId: "trip",
    initialCursor: CURSOR,
    onChanges: () => {},
  })

  async function handleLoad() {
    const result = await loadLatest(load)
    setShown(result.ok ? result.data : result.error)
  }

  return createElement(
    "div",
    null,
    createElement("button", { onClick: () => void handleLoad() }, "Load"),
    shown
  )
}

// A poll response with a change, whatever it is.
function changesAt(cursor: number) {
  const entry = { id: cursor, action: "item_edited", summary: "", itemId: null }
  return { cursor, seen: [cursor], readAt: cursor, log: [entry] }
}

let page: Awaited<ReturnType<typeof renderLivePage>>

beforeEach(() => {
  vi.useFakeTimers()
  load.mockReset()
})

afterEach(async () => {
  await page.unmount()
  vi.useRealTimers()
})

describe("loadLatest (#119)", () => {
  it("gives up when a poll brings changes during every load, and works again later", async () => {
    const loads = Array.from({ length: MAX_LIST_LOADS }, () =>
      openCall<Result<string>>()
    )
    for (const { promise } of loads) load.mockReturnValueOnce(promise)
    load.mockResolvedValue(success("a newer list"))
    page = await renderLivePage(createElement(LoadPage))
    await press("Load")

    for (const [index, { answer }] of loads.entries()) {
      await page.startPoll()
      await page.answerPoll(changesAt(CURSOR + 1 + index))
      answer(success("an old list"))
      await waitFor(0)
    }
    expect(load).toHaveBeenCalledTimes(MAX_LIST_LOADS)
    expect(page.text()).toContain(SOMETHING_WENT_WRONG)
    expect(page.text()).not.toContain("an old list")

    await press("Load")
    expect(page.text()).toContain("a newer list")
  })
})
