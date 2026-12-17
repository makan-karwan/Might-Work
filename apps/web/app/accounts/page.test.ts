// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { logIn, register } from "@/lib/accounts"
import { failure, success, type Result } from "@/lib/result"
import AccountsPage from "./page"

const push = vi.fn()
const params = new URLSearchParams()
const WRONG_PASSWORD = "Wrong email or password."
const LINK_ERROR = "This link is invalid or has expired."

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => params,
}))
vi.mock("@/lib/accounts", () => ({ logIn: vi.fn(), register: vi.fn() }))

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let navigation: ReturnType<typeof pendingRequest<void>>

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.resetAllMocks()
  // A navigation that has not finished loading the next page yet.
  navigation = pendingRequest<void>()
  push.mockReturnValue(navigation.promise)
  params.delete("next")
  params.delete("error")
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  // React links unfinished navigations together, so finish this one before the next test.
  await act(async () => navigation.resolve())
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

// Hold the response until the test has tried switching forms or submitting again.
function pendingRequest<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((accept) => {
    resolve = accept
  })
  return { promise, resolve }
}

function renderPage() {
  act(() => root.render(createElement(AccountsPage)))
}

function switchButton() {
  return container.querySelector<HTMLButtonElement>('button[type="button"]')!
}

function switchForm() {
  act(() => switchButton().click())
}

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

function submitButton() {
  return container.querySelector<HTMLButtonElement>('button[type="submit"]')!
}

// Submit valid fields through the form, leaving authentication timing to the test.
async function submit(password = "example-password") {
  act(() => {
    if (container.querySelector("#name")) fill("name", "Sara")
    fill("email", "sara@example.com")
    fill("password", password)
  })
  await act(async () => {
    submitButton().click()
  })
}

describe("Accounts page", () => {
  it("keeps the link error through autofill and subsequent edits", () => {
    params.set("error", "link")
    renderPage()
    expect(container.textContent).toContain(LINK_ERROR)
    // Autofill can dispatch input events without focusing either field.
    act(() => {
      fill("email", "saved@example.com")
      fill("password", "saved-password")
    })
    expect(container.textContent).toContain(LINK_ERROR)
    act(() => {
      container.querySelector<HTMLInputElement>("#email")!.focus()
      fill("email", "edited@example.com")
    })
    expect(container.textContent).toContain(LINK_ERROR)
    expect(logIn).not.toHaveBeenCalled()
  })

  it("dismisses the link error on submit and clears a new login error on edit", async () => {
    params.set("error", "link")
    const login = pendingRequest<Result>()
    vi.mocked(logIn).mockReturnValueOnce(login.promise)
    renderPage()
    expect(container.textContent).toContain(LINK_ERROR)
    await submit()
    expect(logIn).toHaveBeenCalledOnce()
    expect(container.textContent).not.toContain(LINK_ERROR)
    await act(async () => login.resolve(failure(WRONG_PASSWORD)))
    expect(container.textContent).toContain(WRONG_PASSWORD)
    act(() => fill("password", "corrected-password"))
    expect(container.textContent).not.toContain(WRONG_PASSWORD)
    expect(container.textContent).not.toContain(LINK_ERROR)
  })

  it("dismisses the link error when switching forms and keeps it dismissed", () => {
    params.set("error", "link")
    renderPage()
    expect(container.textContent).toContain(LINK_ERROR)
    switchForm()
    expect(container.textContent).not.toContain(LINK_ERROR)
    switchForm()
    expect(container.textContent).not.toContain(LINK_ERROR)
  })

  it.each([
    ["Welcome Back", "current-password"],
    ["Create Account", "new-password"],
  ])("names the %s form and identifies its inputs", (title, passwordHint) => {
    renderPage()
    if (title === "Create Account") switchForm()
    const headings = container.querySelectorAll("h1")
    expect(headings).toHaveLength(1)
    expect(headings[0]?.textContent).toBe(title)
    expect(
      container.querySelector("form")?.getAttribute("aria-labelledby")
    ).toBe(headings[0]?.id)
    expect(
      container.querySelector("#email")?.getAttribute("autocomplete")
    ).toBe("email")
    expect(
      container.querySelector("#password")?.getAttribute("autocomplete")
    ).toBe(passwordHint)
    if (title === "Create Account") {
      expect(
        container.querySelector("#name")?.getAttribute("autocomplete")
      ).toBe("name")
    }
  })

  it.each(["email", "password"])(
    "clears a login error on editing %s",
    async (field) => {
      vi.mocked(logIn).mockResolvedValueOnce(failure(WRONG_PASSWORD))
      renderPage()
      await submit()
      expect(container.textContent).toContain(WRONG_PASSWORD)
      act(() => fill(field, "changed@example.com"))
      expect(container.textContent).not.toContain(WRONG_PASSWORD)
      expect(logIn).toHaveBeenCalledOnce()
    }
  )

  it.each(["name", "email", "password"])(
    "clears a registration error on editing %s",
    async (field) => {
      const error = "Email already used."
      vi.mocked(register).mockResolvedValueOnce(failure(error))
      renderPage()
      switchForm()
      await submit()
      expect(container.textContent).toContain(error)
      act(() => fill(field, "changed@example.com"))
      expect(container.textContent).not.toContain(error)
      expect(register).toHaveBeenCalledOnce()
    }
  )

  it("keeps the confirmation message while editing registration details", async () => {
    vi.mocked(register).mockResolvedValueOnce(
      success({ needsConfirmation: true })
    )
    renderPage()
    switchForm()
    await submit()
    act(() => {
      fill("name", "Sarah")
      fill("email", "sarah@example.com")
      fill("password", "changed-password")
    })
    expect(container.textContent).toContain("Please check your email")
    expect(register).toHaveBeenCalledOnce()
    expect(push).not.toHaveBeenCalled()
  })

  it("blocks switching during login and clears the error when switching afterwards", async () => {
    const login = pendingRequest<Result>()
    vi.mocked(logIn).mockReturnValueOnce(login.promise)
    renderPage()
    await submit()
    expect(logIn).toHaveBeenCalledOnce()
    expect(submitButton().disabled).toBe(true)
    expect(switchButton().disabled).toBe(true)
    switchForm()
    expect(container.textContent).toContain("Welcome Back")

    await act(async () => login.resolve(failure(WRONG_PASSWORD)))
    expect(container.textContent).toContain(WRONG_PASSWORD)
    expect(switchButton().disabled).toBe(false)
    switchForm()
    expect(container.textContent).toContain("Create Account")
    expect(container.textContent).not.toContain(WRONG_PASSWORD)
    expect(submitButton().disabled).toBe(false)
  })

  it.each([
    [null, "/trips"],
    ["/invitations/123", "/invitations/123"],
    ["https://other.example", "/trips"],
  ])("redirects after login with next=%s", async (next, destination) => {
    if (next) params.set("next", next)
    vi.mocked(logIn).mockResolvedValueOnce(success(null))
    renderPage()
    await submit()
    expect(logIn).toHaveBeenCalledWith({
      email: "sara@example.com",
      password: "example-password",
    })
    expect(push).toHaveBeenCalledExactlyOnceWith(destination)
    expect(submitButton().disabled).toBe(true)
  })

  it("shows invalid credentials and lets the user retry", async () => {
    vi.mocked(logIn).mockResolvedValueOnce(failure(WRONG_PASSWORD))
    renderPage()
    await submit()
    expect(container.textContent).toContain(WRONG_PASSWORD)
    expect(submitButton().disabled).toBe(false)
    expect(push).not.toHaveBeenCalled()
  })

  it.each(["login", "registration"])(
    "recovers from a rejected %s request",
    async (mode) => {
      renderPage()
      const error = new Error("Network offline")
      if (mode === "registration") {
        switchForm()
        vi.mocked(register).mockRejectedValueOnce(error)
      } else {
        vi.mocked(logIn).mockRejectedValueOnce(error)
      }
      await submit()
      expect(container.textContent).toContain(
        "Something went wrong. Please try again."
      )
      expect(submitButton().disabled).toBe(false)
      expect(switchButton().disabled).toBe(false)
      expect(push).not.toHaveBeenCalled()
    }
  )

  it("asks for email confirmation without navigating away", async () => {
    vi.mocked(register).mockResolvedValueOnce(
      success({ needsConfirmation: true })
    )
    renderPage()
    switchForm()
    await submit()
    expect(container.textContent).toContain("Please check your email")
    expect(push).not.toHaveBeenCalled()
    expect(submitButton().disabled).toBe(false)
    expect(switchButton().disabled).toBe(false)
    switchForm()
    expect(container.textContent).toContain("Welcome Back")
    expect(container.textContent).not.toContain("Please check your email")
  })

  it("returns to the invitation when registration creates a session", async () => {
    const next = "/invitations/123"
    params.set("next", next)
    vi.mocked(register).mockResolvedValueOnce(
      success({ needsConfirmation: false })
    )
    renderPage()
    switchForm()
    await submit()
    expect(register).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Sara", next })
    )
    expect(push).toHaveBeenCalledExactlyOnceWith(next)
  })

  it("blocks switching and duplicate registration until a failure allows retry", async () => {
    const registration =
      pendingRequest<Result<{ needsConfirmation: boolean }>>()
    vi.mocked(register).mockReturnValueOnce(registration.promise)
    renderPage()
    switchForm()
    await submit()
    expect(switchButton().disabled).toBe(true)
    expect(submitButton().disabled).toBe(true)
    switchForm()
    expect(container.textContent).toContain("Create Account")
    act(() => submitButton().click())
    expect(register).toHaveBeenCalledOnce()
    await act(async () => registration.resolve(failure("Email already used.")))
    expect(container.textContent).toContain("Email already used.")
    expect(switchButton().disabled).toBe(false)
    expect(submitButton().disabled).toBe(false)
  })

  it("ignores a second form submission while login is pending", async () => {
    const login = pendingRequest<Result>()
    vi.mocked(logIn).mockReturnValueOnce(login.promise)
    renderPage()
    await submit()
    act(() => {
      container.querySelector("form")!.requestSubmit()
    })
    expect(logIn).toHaveBeenCalledOnce()
    await act(async () => login.resolve(success(null)))
    expect(push).toHaveBeenCalledExactlyOnceWith("/trips")
  })

  it("ignores a second submission in the same frame", async () => {
    const login = pendingRequest<Result>()
    vi.mocked(logIn).mockReturnValueOnce(login.promise)
    renderPage()
    act(() => {
      fill("email", "sara@example.com")
      fill("password", "example-password")
    })
    // Both submits run before React re-renders, so only the ref can stop the second one.
    await act(async () => {
      const form = container.querySelector("form")!
      form.requestSubmit()
      form.requestSubmit()
    })
    expect(logIn).toHaveBeenCalledOnce()
    await act(async () => login.resolve(failure(WRONG_PASSWORD)))
  })

  it("lets the user try again when the next page sends them back here", async () => {
    vi.mocked(logIn).mockResolvedValueOnce(success(null))
    renderPage()
    await submit()
    expect(submitButton().disabled).toBe(true)
    expect(switchButton().disabled).toBe(true)
    await act(async () => navigation.resolve())
    expect(submitButton().disabled).toBe(false)
    expect(switchButton().disabled).toBe(false)
  })

  it("keeps the invitation redirect after an attempted switch during login", async () => {
    params.set("next", "/invitations/123")
    const login = pendingRequest<Result>()
    vi.mocked(logIn).mockReturnValueOnce(login.promise)
    renderPage()
    await submit()
    switchForm()
    await act(async () => login.resolve(success(null)))
    expect(push).toHaveBeenCalledExactlyOnceWith("/invitations/123")
    expect(switchButton().disabled).toBe(true)
    expect(submitButton().disabled).toBe(true)
    expect(register).not.toHaveBeenCalled()
  })

  it.each([6, 7, 8, 9])(
    "checks a %i-character password before registration",
    async (length) => {
      vi.mocked(register).mockResolvedValueOnce(
        success({ needsConfirmation: true })
      )
      renderPage()
      switchForm()
      await submit("a".repeat(length))
      expect(register).toHaveBeenCalledTimes(length < 8 ? 0 : 1)
      const password = container.querySelector<HTMLInputElement>("#password")!
      expect(password.minLength).toBe(8)
      const hint = password.getAttribute("aria-describedby")
      expect(document.getElementById(hint!)?.textContent).toContain(
        "At least 8 characters"
      )
    }
  )

  it("allows a short login password after switching back from registration", async () => {
    vi.mocked(logIn).mockResolvedValueOnce(success(null))
    renderPage()
    switchForm()
    switchForm()
    const password = container.querySelector("#password")!
    expect(password.hasAttribute("minlength")).toBe(false)
    expect(container.textContent).not.toContain("At least 8 characters")
    await submit("short")
    expect(logIn).toHaveBeenCalledExactlyOnceWith({
      email: "sara@example.com",
      password: "short",
    })
    expect(push).toHaveBeenCalledExactlyOnceWith("/trips")
  })
})
