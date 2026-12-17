import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "@/lib/supabase/server"
import {
  fakeQuery,
  fakeSupabase,
  type FakeSupabase,
} from "@/lib/testing/fake-supabase"

import { listExpenses, recordExpense, removeExpense } from "./expenses"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

const TRIP = "10000000-0000-0000-0000-000000000001"
const EXPENSE = "40000000-0000-0000-0000-000000000001"
const ALICE = "00000000-0000-0000-0000-00000000000a"
let supabase: FakeSupabase

beforeEach(() => {
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
  supabase.auth.getUser.mockResolvedValue({
    data: { user: { id: "u1" } },
    error: null,
  })
})

const row = {
  id: EXPENSE,
  trip_id: TRIP,
  description: "Dinner",
  amount: "60.50",
  expense_date: "2027-01-11",
  created_at: "2026-12-11T10:00:00Z",
  paid_by: ALICE,
  payer: { id: ALICE, name: "Alice" },
}

const expense = {
  id: EXPENSE,
  tripId: TRIP,
  description: "Dinner",
  amount: 60.5,
  payerId: ALICE,
  paidBy: { id: ALICE, name: "Alice" },
  date: "2027-01-11",
  createdAt: "2026-12-11T10:00:00Z",
}

function asMember() {
  supabase.from.mockReturnValueOnce(fakeQuery({ data: { user_id: "u1" } }))
}

describe("recordExpense", () => {
  it("records an expense paid by another member on a given date", async () => {
    asMember()
    const insert = fakeQuery({ data: row })
    supabase.from.mockReturnValueOnce(insert)

    const result = await recordExpense(TRIP, {
      description: " Dinner ",
      amount: 60.5,
      paidBy: ALICE,
      date: "2027-01-11",
    })

    expect(result).toEqual({ ok: true, data: expense })
    expect(insert.calls).toContainEqual([
      "insert",
      [
        {
          trip_id: TRIP,
          description: "Dinner",
          amount: 60.5,
          paid_by: ALICE,
          expense_date: "2027-01-11",
        },
      ],
    ])
  })

  it("defaults the payer to the logged-in user and the date to today", async () => {
    asMember()
    const insert = fakeQuery({ data: row })
    supabase.from.mockReturnValueOnce(insert)

    await recordExpense(TRIP, { description: "Taxi", amount: 0.1 + 0.2 })

    expect(insert.calls[0]).toEqual([
      "insert",
      [{ trip_id: TRIP, description: "Taxi", amount: 0.3, paid_by: "u1" }],
    ])
  })

  it.each([
    [
      { description: "", amount: 5 },
      "Enter a description (up to 200 characters).",
    ],
    [
      { description: "x".repeat(201), amount: 5 },
      "Enter a description (up to 200 characters).",
    ],
    [undefined, "Enter a description (up to 200 characters)."],
    [{ description: "Taxi", amount: 0 }, "Enter an amount more than 0."],
    [{ description: "Taxi", amount: -5 }, "Enter an amount more than 0."],
    [
      { description: "Taxi", amount: Number.NaN },
      "Enter an amount more than 0.",
    ],
    [{ description: "Taxi", amount: "5" }, "Enter an amount more than 0."],
    [
      { description: "Taxi", amount: 100_000_000 },
      "Enter an amount more than 0.",
    ],
    [
      { description: "Taxi", amount: 1.234 },
      "The amount can have at most 2 decimals.",
    ],
    [{ description: "Taxi", amount: 5, paidBy: "bob" }, "Choose who paid."],
    [{ description: "Taxi", amount: 5, date: "today" }, "Choose a date."],
  ])("rejects invalid input %#", async (input, message) => {
    expect(await recordExpense(TRIP, input as never)).toEqual({
      ok: false,
      error: message,
    })
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it("says Trip not found for a trip the user is not on", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(
      await recordExpense(TRIP, { description: "Taxi", amount: 5 })
    ).toEqual({
      ok: false,
      error: "Trip not found",
    })
  })

  it("refuses a payer who is not on the trip", async () => {
    asMember()
    supabase.from.mockReturnValueOnce(
      fakeQuery({ error: { code: "42501", message: "rls" } })
    )

    expect(
      await recordExpense(TRIP, {
        description: "Taxi",
        amount: 5,
        paidBy: ALICE,
      })
    ).toEqual({
      ok: false,
      error: "The payer must be a member of the trip.",
    })
  })

  it("passes on other database errors", async () => {
    asMember()
    supabase.from.mockReturnValueOnce(
      fakeQuery({ error: { code: "XX000", message: "boom" } })
    )

    expect(
      await recordExpense(TRIP, { description: "Taxi", amount: 5 })
    ).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("removeExpense", () => {
  it("removes the expense", async () => {
    const del = fakeQuery({ data: { id: EXPENSE } })
    supabase.from.mockReturnValueOnce(del)

    expect(await removeExpense(EXPENSE)).toEqual({ ok: true, data: null })
    expect(del.calls).toContainEqual(["delete", []])
    expect(del.calls).toContainEqual(["eq", ["id", EXPENSE]])
  })

  it("says Expense not found for an invalid id", async () => {
    expect(await removeExpense("x")).toEqual({
      ok: false,
      error: "Expense not found",
    })
  })

  it("says Expense not found when nothing was removed", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await removeExpense(EXPENSE)).toEqual({
      ok: false,
      error: "Expense not found",
    })
  })

  it("passes on database errors", async () => {
    supabase.from.mockReturnValueOnce(
      fakeQuery({ error: { message: "timeout" } })
    )

    expect(await removeExpense(EXPENSE)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("listExpenses", () => {
  it("lists the trip's expenses, newest first", async () => {
    asMember()
    const list = fakeQuery({
      data: [
        row,
        { ...row, payer: null },
        { ...row, paid_by: null, payer: null },
      ],
    })
    supabase.from.mockReturnValueOnce(list)

    expect(await listExpenses(TRIP)).toEqual({
      ok: true,
      data: [
        expense,
        // A payer who left keeps their id even when their profile is hidden.
        { ...expense, paidBy: null },
        { ...expense, payerId: null, paidBy: null },
      ],
    })
    expect(list.calls).toContainEqual(["eq", ["trip_id", TRIP]])
    expect(list.calls).toContainEqual([
      "order",
      ["expense_date", { ascending: false }],
    ])
    expect(list.calls).toContainEqual([
      "order",
      ["created_at", { ascending: false }],
    ])
  })

  it("says Trip not found for a trip the user is not on", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await listExpenses(TRIP)).toEqual({
      ok: false,
      error: "Trip not found",
    })
  })

  it("passes on database errors", async () => {
    asMember()
    supabase.from.mockReturnValueOnce(
      fakeQuery({ error: { message: "timeout" } })
    )

    expect(await listExpenses(TRIP)).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})
