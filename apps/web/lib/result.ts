// What every backend function returns, so the frontend can show either the data or a message.
//   const result = await createTrip(...)
//   if (!result.ok) showError(result.error)
export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string }

export function success<T>(data: T): Result<T> {
  return { ok: true, data }
}

export function failure<T = never>(error: string): Result<T> {
  return { ok: false, error }
}

export const NOT_LOGGED_IN = "You need to log in first."

// Server functions can be called with any POST body, so check inputs before trusting them.
// Returns the trimmed text, or null when it is missing or empty.
export function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed === "" ? null : trimmed
}
