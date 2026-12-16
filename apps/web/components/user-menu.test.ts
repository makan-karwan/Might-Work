import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { deleteAccount } from "@/lib/accounts"
import { LOGIN_PATH, MY_TRIPS_PATH, NEW_TRIP_PATH } from "@/lib/paths"
import { failure, success } from "@/lib/result"

import {
  ACCOUNT_DELETED_MESSAGE,
  runDeleteAccount,
  UserMenu,
} from "./user-menu"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}))
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock("@/lib/accounts", () => ({
  deleteAccount: vi.fn(),
  logOut: vi.fn(),
}))

// Expose dropdown and confirmation dialog contents in the Node test environment.
vi.mock("@workspace/ui/components/dropdown-menu", () => {
  const passthrough = ({ children }: { children: ReactNode }) => children
  return {
    DropdownMenu: passthrough,
    DropdownMenuTrigger: passthrough,
    DropdownMenuContent: passthrough,
    DropdownMenuGroup: passthrough,
    DropdownMenuLabel: passthrough,
    DropdownMenuSeparator: () => null,
    DropdownMenuItem: ({
      children,
      variant,
    }: {
      children: ReactNode
      variant?: string
    }) =>
      createElement("div", { "data-variant": variant ?? "default" }, children),
  }
})

vi.mock("@workspace/ui/components/alert-dialog", () => {
  const passthrough = ({ children }: { children: ReactNode }) => children
  return {
    AlertDialog: passthrough,
    AlertDialogContent: passthrough,
    AlertDialogHeader: passthrough,
    AlertDialogFooter: passthrough,
    AlertDialogTitle: ({ children }: { children: ReactNode }) =>
      createElement("h2", null, children),
    AlertDialogDescription: ({ children }: { children: ReactNode }) =>
      createElement("p", null, children),
    AlertDialogCancel: ({ children }: { children: ReactNode }) =>
      createElement("button", { type: "button" }, children),
    AlertDialogAction: ({ children }: { children: ReactNode }) =>
      createElement("button", { type: "button" }, children),
  }
})

const SAMPLE_USER = {
  id: "00000000-0000-0000-0000-00000000000a",
  name: "Alice",
  email: "alice@example.com",
}

function renderMenu(needsSetup = false): string {
  return renderToStaticMarkup(
    createElement(UserMenu, { user: SAMPLE_USER, needsSetup })
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("UserMenu (US-03)", () => {
  it("renders quick links, Log out and a destructive Delete account item with confirmation copy", () => {
    const html = renderMenu(false)

    expect(html).toContain('aria-label="Account menu for Alice"')
    expect(html).toContain("Alice")
    expect(html).toContain("alice@example.com")
    expect(html).toContain(`href="${MY_TRIPS_PATH}"`)
    expect(html).toContain(`href="${NEW_TRIP_PATH}"`)
    expect(html).toContain("Log out")
    expect(html).toContain('data-variant="destructive"')
    expect(html).toContain("Delete account")
    expect(html).toContain("Delete your account?")
    expect(html).toContain(
      "immediately erases your name and email (alice@example.com)"
    )
  })

  it("hides trip navigation while setup is incomplete but keeps Log out and Delete account", () => {
    const html = renderMenu(true)

    expect(html).not.toContain(`href="${MY_TRIPS_PATH}"`)
    expect(html).not.toContain(`href="${NEW_TRIP_PATH}"`)
    expect(html).toContain("Log out")
    expect(html).toContain("Delete account")
  })

  it("redirects to the login page and shows a confirmation toast after deleting the account", async () => {
    vi.mocked(deleteAccount).mockResolvedValueOnce(success(null))
    const router = { replace: vi.fn(), refresh: vi.fn() }

    expect(await runDeleteAccount(router)).toBeNull()
    expect(deleteAccount).toHaveBeenCalledOnce()
    expect(toast.success).toHaveBeenCalledWith(ACCOUNT_DELETED_MESSAGE)
    expect(router.replace).toHaveBeenCalledWith(LOGIN_PATH)
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it("keeps the user on the page and reports the error when account deletion fails", async () => {
    vi.mocked(deleteAccount).mockResolvedValueOnce(
      failure("Could not delete account.")
    )
    const router = { replace: vi.fn(), refresh: vi.fn() }

    expect(await runDeleteAccount(router)).toBe("Could not delete account.")
    expect(toast.error).toHaveBeenCalledWith("Could not delete account.")
    expect(router.replace).not.toHaveBeenCalled()
    expect(router.refresh).not.toHaveBeenCalled()
  })
})
