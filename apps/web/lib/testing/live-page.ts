// Drives a live trip page in a test: renders the real component in happy-dom, lets the test answer
// its polls when it wants, and clicks and types like a member would.
import { act, createElement, StrictMode, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { vi } from "vitest"

import { TooltipProvider } from "@workspace/ui/components/tooltip"

import { LIVE_REFRESH_INTERVAL_MS } from "@/lib/live-updates"

// Lets React run effects and state updates inside act.
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)

// A promise that the test settles itself, for a server call that is still on its way.
export function openCall<T>() {
  let answer!: (value: T) => void
  const promise = new Promise<T>((resolve) => {
    answer = resolve
  })
  return { promise, answer }
}

// Renders the page with a fetch that records every poll. Needs fake timers. In strict mode, as in
// development: React then runs every effect, its cleanup and the effect again.
export async function renderLivePage(page: ReactElement) {
  const polls: { url: string; answer: (response: Response) => void }[] = []
  const fetchMock = vi.fn((url: string) => {
    const { promise, answer } = openCall<Response>()
    polls.push({ url, answer })
    return promise
  })
  vi.stubGlobal("fetch", fetchMock)

  const container = document.body.appendChild(document.createElement("div"))
  const root = createRoot(container)
  const provider = createElement(TooltipProvider, null, page)
  await act(async () => root.render(createElement(StrictMode, null, provider)))

  return {
    text: () => document.body.textContent ?? "",
    pollUrls: () => fetchMock.mock.calls.map(([url]) => url),
    // Waits until the next poll is sent.
    startPoll: () => waitFor(LIVE_REFRESH_INTERVAL_MS),
    // Answers the oldest poll that is still open with this JSON.
    async answerPoll(body: unknown) {
      const poll = polls.shift()
      if (!poll) throw new Error("There is no open poll")
      await act(async () => poll.answer(Response.json(body)))
      // A poll that should follow at once does.
      await waitFor(0)
    },
    async unmount() {
      await act(async () => root.unmount())
      container.remove()
    },
  }
}

// Lets this much time pass, and everything that happens in it.
export async function waitFor(milliseconds: number) {
  await act(() => vi.advanceTimersByTimeAsync(milliseconds))
}

// Presses the first button with exactly this text.
export async function press(label: string) {
  const button = [...document.querySelectorAll("button")].find(
    (candidate) => candidate.textContent?.trim() === label
  )
  if (!button) throw new Error(`There is no "${label}" button`)
  await act(async () => button.click())
  await waitFor(0)
}

// Sends the form that is open on the page.
export async function submitForm() {
  const button = document.querySelector<HTMLButtonElement>(
    "form button[type=submit]"
  )
  if (!button) throw new Error("There is no open form")
  await act(async () => button.click())
  await waitFor(0)
}

// Types into the field with this id.
export async function fill(id: string, value: string) {
  const field = document.getElementById(id) as HTMLInputElement | null
  if (!field) throw new Error(`There is no "${id}" field`)
  // React ignores a value that was set on the field itself, so use the browser's own setter.
  const setValue = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(field),
    "value"
  )?.set
  await act(async () => {
    setValue?.call(field, value)
    field.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
