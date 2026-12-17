// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { recordExpense, type Expense } from "@/lib/expenses"
import { failure, success, type Result } from "@/lib/result"

import { ExpenseForm } from "./expense-form"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("@/lib/expenses", () => ({ recordExpense: vi.fn() }))

const EXPENSE: Expense = {
  id: "expense-1",
  tripId: "trip-1",
  description: "Dinner",
  amount: 10.5,
  payerId: "member-1",
  paidBy: { id: "member-1", name: "Ahmed" },
  date: "2026-12-18",
  createdAt: "2026-12-17T21:30:00Z",
}

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.mocked(recordExpense).mockResolvedValue(success(EXPENSE))
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function renderForm(onExpenseRecorded?: (expense: Expense) => void) {
  act(() =>
    root.render(
      createElement(ExpenseForm, {
        tripId: "trip-1",
        members: [{ id: "member-1", name: "Ahmed" }],
        onExpenseRecorded,
      })
    )
  )
}

// Native setters let React observe genuine input changes in happy-dom.
function fill(field: string, value: string) {
  const input = container.querySelector<HTMLInputElement>(`#expense-${field}`)!
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )!.set!
  setter.call(input, value)
  input.dispatchEvent(new Event("input", { bubbles: true }))
}

function enterExpense(amount = "10,5") {
  act(() => {
    fill("description", "Dinner")
    fill("amount", amount)
  })
}

function dispatchSubmit() {
  container
    .querySelector("form")!
    .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
}

async function submit() {
  await act(async () => dispatchSubmit())
}

describe("ExpenseForm", () => {
  it("uses the local calendar at submission after the form has crossed midnight", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-12-17T20:30:00Z"))
    // Model a browser at UTC+3 without depending on the test machine's time zone.
    vi.spyOn(Date.prototype, "getFullYear").mockReturnValue(2026)
    vi.spyOn(Date.prototype, "getMonth").mockReturnValue(11)
    const localDay = vi.spyOn(Date.prototype, "getDate").mockReturnValue(17)
    renderForm()
    enterExpense()
    vi.setSystemTime(new Date("2026-12-17T21:30:00Z"))
    localDay.mockReturnValue(18)
    await submit()
    expect(recordExpense).toHaveBeenCalledExactlyOnceWith("trip-1", {
      description: "Dinner",
      amount: 10.5,
      date: "2026-12-18",
    })
    expect(new Date().toISOString().slice(0, 10)).toBe("2026-12-17")
    expect(container.textContent).toContain("Expense recorded.")
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("preserves a selected date and payer and calls the success callback", async () => {
    const recorded = vi.fn()
    renderForm(recorded)
    enterExpense()
    act(() => {
      fill("date", "2026-12-10")
      const payer =
        container.querySelector<HTMLSelectElement>("#expense-payer")!
      payer.value = "member-1"
      payer.dispatchEvent(new Event("change", { bubbles: true }))
    })
    await submit()
    expect(recordExpense).toHaveBeenCalledExactlyOnceWith("trip-1", {
      description: "Dinner",
      amount: 10.5,
      paidBy: "member-1",
      date: "2026-12-10",
    })
    expect(recorded).toHaveBeenCalledExactlyOnceWith(EXPENSE)
    expect(refresh).not.toHaveBeenCalled()
    expect(
      container.querySelector<HTMLInputElement>("#expense-date")!.value
    ).toBe("")
    act(() => fill("description", "Taxi"))
    expect(container.textContent).toContain("Expense recorded.")
  })

  it("keeps an amount validation error until the amount is edited", async () => {
    renderForm()
    enterExpense("1,234")
    await submit()
    const error =
      "Enter an amount like 10.50 or 10,50, with up to 2 decimal places and no thousands separators."
    expect(container.textContent).toContain(error)
    expect(recordExpense).not.toHaveBeenCalled()
    act(() => fill("description", "Taxi"))
    expect(container.textContent).toContain(error)
    act(() => fill("amount", "1,23"))
    expect(container.textContent).not.toContain(error)
    await submit()
    expect(recordExpense).toHaveBeenCalledOnce()
  })

  it.each(["description", "amount", "date", "payer"])(
    "clears an unstructured server error when %s changes",
    async (field) => {
      vi.mocked(recordExpense).mockResolvedValueOnce(failure("Could not save."))
      renderForm()
      enterExpense()
      await submit()
      expect(container.textContent).toContain("Could not save.")
      act(() => {
        if (field === "payer") {
          const payer =
            container.querySelector<HTMLSelectElement>("#expense-payer")!
          payer.value = "member-1"
          payer.dispatchEvent(new Event("change", { bubbles: true }))
          return
        }
        fill(field, field === "date" ? "2026-12-10" : "12")
      })
      expect(container.textContent).not.toContain("Could not save.")
    }
  )

  it("clears a thrown request error on edit and allows retry", async () => {
    vi.mocked(recordExpense).mockRejectedValueOnce(new Error("Offline"))
    renderForm()
    enterExpense()
    await submit()
    const error = "Could not record the expense. Please try again."
    expect(container.textContent).toContain(error)
    act(() => fill("amount", "12,5"))
    expect(container.textContent).not.toContain(error)
    await submit()
    expect(recordExpense).toHaveBeenCalledTimes(2)
    expect(container.textContent).toContain("Expense recorded.")
  })

  it("blocks duplicate submits before rerender and while the request is pending", async () => {
    let resolve!: (value: Result<Expense>) => void
    vi.mocked(recordExpense).mockReturnValueOnce(
      new Promise((accept) => {
        resolve = accept
      })
    )
    renderForm()
    enterExpense()
    await act(async () => {
      dispatchSubmit()
      dispatchSubmit()
    })
    expect(recordExpense).toHaveBeenCalledOnce()
    expect(container.querySelector("fieldset")!.disabled).toBe(true)
    await submit()
    expect(recordExpense).toHaveBeenCalledOnce()
    await act(async () => resolve(success(EXPENSE)))
    expect(container.querySelector("fieldset")!.disabled).toBe(false)
    expect(container.textContent).toContain("Expense recorded.")
  })
})
