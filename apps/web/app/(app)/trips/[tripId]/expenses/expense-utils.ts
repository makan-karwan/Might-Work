import {
  computeBalances,
  membersWhoHadJoined,
  sharingMembers,
} from "@/lib/balances"
import { failure, success, type Result } from "@/lib/result"
import { countLabel } from "@/lib/trip-display"

const CENTS_PER_UNIT = 100
const DECIMAL_PLACES = 2
const MAX_AMOUNT_CENTS = 9_999_999_999
const AMOUNT_PATTERN = /^(\d+)(?:[.,](\d{1,2}))?$/
const AMOUNT_RANGE_ERROR = "Enter an amount more than 0, up to 99999999.99."
// The page only shows the date someone chose for an expense, but what counts is when it was recorded.
// Someone who leaves and rejoins gets a new join time.
const SHARING_RULE =
  "Each expense is shared equally between the current members who were on the trip when it was recorded, whatever date it shows. Anyone who joined or rejoined later owes nothing for it."
const SHARING_EXCEPTION =
  "The exception: if nobody from that time is still on the trip, all current members share the expense."
const NAME_LIST = new Intl.ListFormat("en-GB", { type: "conjunction" })

type RecordedExpense = { createdAt: string }
type JoinedMember = { id: string; name: string; joinedAt: string }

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

// What the group has spent together. Adds whole cents, because 0.1 + 0.2 is not 0.3 in JavaScript.
export function totalSpent(expenses: readonly { amount: number }[]): number {
  const cents = expenses.reduce(
    (sum, { amount }) => sum + Math.round(amount * CENTS_PER_UNIT),
    0
  )
  return cents / CENTS_PER_UNIT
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

// The text at the top of the page: who shares an expense. The exception is only explained when the
// trip has such an expense, so it does not puzzle everyone else.
export function describeSharingRule(
  expenses: readonly RecordedExpense[],
  members: readonly JoinedMember[]
): string {
  const hasException =
    members.length > 0 &&
    expenses.some(
      (expense) => membersWhoHadJoined(expense, members).length === 0
    )
  return hasException ? `${SHARING_RULE} ${SHARING_EXCEPTION}` : SHARING_RULE
}

// Names the members who share an expense, or null when every current member does. All of them are
// named, so someone who joined later can see that they are not one of them.
export function formatExpenseSharers(
  expense: RecordedExpense,
  members: readonly JoinedMember[]
): string | null {
  const sharing = sharingMembers(expense, members)
  if (sharing.length === members.length) return null

  return `Shared only by ${NAME_LIST.format(sharing.map((member) => member.name))}`
}
