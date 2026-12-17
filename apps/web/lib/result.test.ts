import { describe, expect, it, vi } from "vitest"

import { SOMETHING_WENT_WRONG, unexpectedError } from "./result"

describe("unexpectedError", () => {
  it("logs the database error and shows a general message", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const error = { message: "permission denied for table expenses" }

    expect(unexpectedError(error)).toEqual({
      ok: false,
      error: SOMETHING_WENT_WRONG,
    })
    expect(log).toHaveBeenCalledWith(error)
  })
})
