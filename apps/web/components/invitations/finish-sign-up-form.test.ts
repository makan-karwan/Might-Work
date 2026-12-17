// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { finishInvitedSignUp } from "@/lib/accounts"
import { success } from "@/lib/result"
import { FinishSignUpForm } from "./finish-sign-up-form"

const refresh = vi.fn()

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }))
vi.mock("@/lib/accounts", () => ({ finishInvitedSignUp: vi.fn() }))

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.resetAllMocks()
  vi.mocked(finishInvitedSignUp).mockResolvedValue(success(null))
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  act(() => root.render(createElement(FinishSignUpForm)))
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

// Use the native setter so React sees a change when the input event fires.
function fill(id: string, value: string) {
  const input = container.querySelector<HTMLInputElement>(`#${id}`)!
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )!.set!
  setter.call(input, value)
  input.dispatchEvent(new Event("input", { bubbles: true }))
}

// Fills in the form and presses the button, so the form's own checks run first.
async function submitPassword(password: string) {
  act(() => {
    fill("name", "Sara")
    fill("new-password", password)
  })
  await act(async () => {
    container.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
  })
}

describe("FinishSignUpForm password length (US-07)", () => {
  it("says how long the password must be", () => {
    const input = container.querySelector("#new-password")!
    // The hint is linked to the field, so screen readers read it there too.
    const hint = input.getAttribute("aria-describedby")
    expect(document.getElementById(hint!)?.textContent).toBe(
      "At least 8 characters."
    )
  })

  it.each(["sixsix", "seven77"])(
    "refuses %s without asking the server",
    async (password) => {
      await submitPassword(password)
      const input = container.querySelector<HTMLInputElement>("#new-password")!
      expect(input.validity.tooShort).toBe(true)
      expect(finishInvitedSignUp).not.toHaveBeenCalled()
    }
  )

  it("sends a password of 8 characters", async () => {
    await submitPassword("eight888")
    expect(finishInvitedSignUp).toHaveBeenCalledExactlyOnceWith({
      name: "Sara",
      password: "eight888",
    })
    expect(refresh).toHaveBeenCalledOnce()
  })
})
