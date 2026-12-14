import { failure, success, type Result } from "@/lib/result"

const CENTS_PER_UNIT = 100
const DECIMAL_PLACES = 2
const MAX_AMOUNT_CENTS = 9_999_999_999
const AMOUNT_PATTERN = /^(\d+)(?:\.(\d{1,2}))?$/
const AMOUNT_RANGE_ERROR = "Enter an amount more than 0, up to 99999999.99."

// Parse whole cents before converting to the existing backend's numeric input.
export function parseExpenseAmount(value: string): Result<number> {
  const text = value.trim()
  if (text.startsWith("-")) return failure(AMOUNT_RANGE_ERROR)

  const match = AMOUNT_PATTERN.exec(text)
  if (!match) return failure("Enter an amount with at most 2 decimal places.")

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
