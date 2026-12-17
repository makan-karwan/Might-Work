// @vitest-environment happy-dom
import { act, createElement, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { HOME_PATH } from "@/lib/paths"
import RootError from "./error"
import GlobalError from "./global-error"
import NotFound from "./not-found"

// The Next.js compiler replaces this call with the font's generated class names.
vi.mock("next/font/google", () => ({
  Inter: () => ({ variable: "inter-font" }),
}))

const ERROR = new Error("The database cannot be reached.")

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

// Shows a page and returns its main heading.
function show(page: ReactElement) {
  act(() => root.render(page))
  return container.querySelector("[role=heading][aria-level='1']")?.textContent
}

describe("app/error.tsx (issue #122)", () => {
  it("shows the app's error message in a frame of its own, and tries again", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const retry = vi.fn()

    expect(show(createElement(RootError, { error: ERROR, retry }))).toBe(
      "Something went wrong"
    )
    expect(container.querySelector("header")?.textContent).toBe("Rebaz")
    expect(log).toHaveBeenCalledWith(ERROR)

    act(() => container.querySelector("button")!.click())
    expect(retry).toHaveBeenCalledOnce()
  })
})

describe("app/global-error.tsx (issue #122)", () => {
  it("brings its own document with the app's font, title and error message", () => {
    const html = renderToStaticMarkup(
      createElement(GlobalError, { error: ERROR, retry: vi.fn() })
    )

    expect(html).toMatch(/^<html lang="en" class="[^"]*\binter-font\b/)
    expect(html).toContain("<title>Something went wrong · Rebaz</title>")
    expect(html).toContain("This page could not be loaded.")
    expect(html).toContain("Try again")
  })
})

describe("app/not-found.tsx (issue #122)", () => {
  it("says the page does not exist and leads to the home page", () => {
    expect(show(createElement(NotFound))).toBe("Page not found")
    expect(container.querySelector("main a")?.getAttribute("href")).toBe(
      HOME_PATH
    )
  })
})
