"use server"

// Record and list shared expenses (issue #65, US-17, US-18). Every expense is split equally between
// the trip's current members who had joined when it was recorded (createdAt); see computeBalances
// in lib/balances.ts for who owes whom.

import {
  cleanText,
  failure,
  success,
  unexpectedError,
  type Result,
} from "@/lib/result"
import { createClient } from "@/lib/supabase/server"
import { isId, requireTripMember } from "@/lib/trip-access"

export type ExpenseInput = {
  description: string
  amount: number // in the trip's currency, more than 0, at most 2 decimals
  paidBy?: string // a member's user id; defaults to the logged-in user
  date?: string // YYYY-MM-DD; defaults to today
}

export type Expense = {
  id: string
  tripId: string
  description: string
  amount: number
  // The payer's id, even when their profile is hidden (they left and share no trip with the
  // viewer). Null only if they deleted their account.
  payerId: string | null
  // The payer's id and name; null if the viewer may no longer see their profile or it is deleted.
  paidBy: { id: string; name: string } | null
  date: string
  createdAt: string
}

const EXPENSE_NOT_FOUND = "Expense not found"
const EXPENSE_COLUMNS =
  "id, trip_id, description, amount, expense_date, created_at, paid_by, payer:profiles(id, name)"
const MAX_DESCRIPTION_LENGTH = 200
const MAX_AMOUNT = 99_999_999.99
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

// US-17: record an expense paid by a member of the trip.
export async function recordExpense(
  tripId: string,
  input: ExpenseInput
): Promise<Result<Expense>> {
  const description = cleanText(input?.description)
  if (!description || description.length > MAX_DESCRIPTION_LENGTH) {
    return failure(
      `Enter a description (up to ${MAX_DESCRIPTION_LENGTH} characters).`
    )
  }
  const amount = input.amount
  if (typeof amount !== "number" || !(amount > 0) || amount > MAX_AMOUNT) {
    return failure("Enter an amount more than 0.")
  }
  if (Math.round(amount * 100) !== Number((amount * 100).toFixed(6))) {
    return failure("The amount can have at most 2 decimals.")
  }
  if (input.paidBy !== undefined && !isId(input.paidBy))
    return failure("Choose who paid.")
  if (input.date !== undefined && !DATE_PATTERN.test(String(input.date))) {
    return failure("Choose a date.")
  }

  const supabase = await createClient()
  const access = await requireTripMember(supabase, tripId)
  if (!access.ok) return access

  const { data, error } = await supabase
    .from("expenses")
    .insert({
      trip_id: access.data.tripId,
      description,
      amount: Math.round(amount * 100) / 100,
      paid_by: input.paidBy ?? access.data.userId,
      ...(input.date && { expense_date: input.date }),
    })
    .select(EXPENSE_COLUMNS)
    .single()

  if (error) {
    // The access rules refuse a payer who is not on the trip.
    return error.code === "42501"
      ? failure("The payer must be a member of the trip.")
      : unexpectedError(error)
  }
  return success(toExpense(data))
}

// Remove an expense. Any member of the trip can remove one.
export async function removeExpense(expenseId: string): Promise<Result> {
  if (!isId(expenseId)) return failure(EXPENSE_NOT_FOUND)

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", expenseId)
    .select("id")
    .maybeSingle()

  if (error) return unexpectedError(error)
  return data ? success(null) : failure(EXPENSE_NOT_FOUND)
}

// US-18: the trip's expenses, newest first.
export async function listExpenses(tripId: string): Promise<Result<Expense[]>> {
  const supabase = await createClient()
  const access = await requireTripMember(supabase, tripId)
  if (!access.ok) return access

  const { data, error } = await supabase
    .from("expenses")
    .select(EXPENSE_COLUMNS)
    .eq("trip_id", access.data.tripId)
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false })

  if (error) return unexpectedError(error)
  return success(data.map(toExpense))
}

type ExpenseRow = {
  id: string
  trip_id: string
  description: string
  amount: number
  expense_date: string
  created_at: string
  paid_by: string | null
  payer: { id: string; name: string } | null
}

function toExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    tripId: row.trip_id,
    description: row.description,
    // numeric columns can arrive as strings
    amount: Number(row.amount),
    payerId: row.paid_by,
    paidBy: row.payer,
    date: row.expense_date,
    createdAt: row.created_at,
  }
}
