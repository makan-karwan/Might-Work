// Calling a server function from the browser can fail before it even runs: the connection drops,
// or the app was updated and the page is old. The pages call them through safeCall (issue #20), so
// such a failure becomes a message like any other instead of a broken page or an endless spinner.

import { failure, type Result } from "@/lib/result"

export const CONNECTION_PROBLEM =
  "Something went wrong. Check your connection, or reload the page, and try again."

// Runs `call` and gives back its Result, or a failure with CONNECTION_PROBLEM if the call throws.
export async function safeCall<T>(
  call: () => Promise<Result<T>>
): Promise<Result<T>> {
  try {
    return await call()
  } catch {
    return failure(CONNECTION_PROBLEM)
  }
}
