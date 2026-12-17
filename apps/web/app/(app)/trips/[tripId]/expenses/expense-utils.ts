import { computeBalances } from "@/lib/balances"
import { failure, success, type Result } from "@/lib/result"
import { countLabel } from "@/lib/trip-display"

const CENTS_PER_UNIT = 100
const DECIMAL_PLACES = 2
const MAX_AMOUNT_CENTS = 9_999_999_999
const AMOUNT_PATTERN = /^(\d+)(?:[.,](\d{1,2}))?$/
const AMOUNT_RANGE_ERROR = "Enter an amount more than 0, up to 99999999.99."

// Parse whole cents before converting to the existing backend's numeric input.
export function parseExpenseAmount(value: string): Result<number> {
  const text = value.trim()
  if (text.startsWith("-")) return failure(AMOUNT_RANGE_ERROR)

  const match = AMOUNT_PATTERN.exec(text)
  if (!match)
    return failure(
      "Enter an amount like 10.50 or 10,50, with up to 2 decimal places and no thousands separators."
    )

  const cents =
    Number(match[1]) * CENTS_PER_UNIT +
    Number((match[2] ?? "").padEnd(DECIMAL_PLACES, "0"))

  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > MAX_AMOUNT_CENTS) {
    return failure(AMOUNT_RANGE_ERROR)
  }

  return success(cents / CENTS_PER_UNIT)
}

export function formatAmount(amount: number): string {
  return amount.toFixed(DECIMAL_PLACES)
}

// Each current member's share of a new expense, in the same cents allocation as the balances. A new
// expense is recorded now, so every current member shares it. Nobody paid yet, so the line that
// credits the payer is left out.
export function previewShares(amount: number, memberIds: string[]): number[] {
  return (
    computeBalances(
      [{ amount, payerId: null }],
      memberIds.map((id) => ({ id }))
    )
      .filter((balance) => !balance.former)
      // "|| 0" turns the -0 of an empty share into 0.
      .map((balance) => -balance.balance || 0)
  )
}

// Formats the live per-member share hint under Amount, leaving out the payer credit line.
export function formatExpenseSplitHint(
  amount: string,
  memberIds: readonly string[]
): string {
  const parsedAmount = parseExpenseAmount(amount)
  const shares = parsedAmount.ok
    ? previewShares(parsedAmount.data, [...memberIds])
    : []

  if (shares.length === 0) {
    return `Split equally among ${countLabel(memberIds.length, "member")}, to the nearest cent.`
  }

  const smallestShare = Math.min(...shares)
  const largestShare = Math.max(...shares)
  if (smallestShare === largestShare) {
    return `${formatAmount(smallestShare)} per member.`
  }
  return `${formatAmount(smallestShare)}–${formatAmount(largestShare)} per member. Extra cents follow member order.`
}
