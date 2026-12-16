import { useTheme } from "next-themes"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ThemeToggle } from "./theme-toggle"

vi.mock("next-themes", () => ({ useTheme: vi.fn() }))

const menu = vi.hoisted(() => ({
  onValueChange: undefined as ((value: string) => void) | undefined,
}))

// Expose the menu's selection callback in the Node test environment.
vi.mock("@workspace/ui/components/dropdown-menu", () => {
  const childrenOnly = ({ children }: { children: ReactNode }) => children
  return {
    DropdownMenu: childrenOnly,
    DropdownMenuTrigger: childrenOnly,
    DropdownMenuContent: childrenOnly,
    DropdownMenuRadioGroup: ({
      children,
      value,
      onValueChange,
    }: {
      children: ReactNode
      value?: string
      onValueChange: (value: string) => void
    }) => {
      menu.onValueChange = onValueChange
      return createElement("div", { "data-theme": value }, children)
    },
    DropdownMenuRadioItem: ({
      children,
      value,
    }: {
      children: ReactNode
      value: string
    }) => createElement("span", { "data-choice": value }, children),
  }
})

// Render the control with a known provider preference and capture changes.
function renderToggle(theme?: string) {
  const setTheme = vi.fn()
  vi.mocked(useTheme).mockReturnValue({
    theme,
    setTheme,
    themes: ["light", "dark", "system"],
  })
  return { html: renderToStaticMarkup(createElement(ThemeToggle)), setTheme }
}

describe("ThemeToggle", () => {
  it("provides an accessible trigger and all three choices", () => {
    const { html } = renderToggle()
    expect(html).toContain('aria-label="Choose theme"')
    expect(html).toContain("D to toggle")
    expect(html).toContain('data-choice="light">Light')
    expect(html).toContain('data-choice="dark">Dark')
    expect(html).toContain('data-choice="system">System')
  })

  it.each([
    ["light", "dark"],
    ["dark", "system"],
    ["system", "light"],
  ])("shows %s as selected and lets the user choose %s", (current, next) => {
    const { html, setTheme } = renderToggle(current)
    expect(html).toContain(`data-theme="${current}"`)
    menu.onValueChange?.(next)
    expect(setTheme).toHaveBeenCalledExactlyOnceWith(next)
  })

  it("keeps icon markup stable before the theme preference is available", () => {
    const beforeMount = renderToggle().html
    expect(beforeMount).toContain("dark:hidden")
    expect(beforeMount).toContain("hidden dark:block")
    expect(renderToggle("dark").html.replace(' data-theme="dark"', "")).toBe(
      beforeMount
    )
  })
})
