import { describe, expect, it } from "vitest"

import {
  isValid,
  MAX_TITLE_LENGTH,
  submitHint,
  validateNewTrip,
  type NewTripForm,
} from "./trip-form"

const TODAY = "2026-12-12"
const ISTANBUL = {
  id: 5,
  city: "Istanbul",
  country: "Türkiye",
  region: "Istanbul",
  imageUrl: null,
  imageCredit: null,
  imageSourceUrl: null,
}
const valid: NewTripForm = {
  destination: ISTANBUL,
  startDate: "2026-12-20",
  endDate: "2026-12-27",
  title: "",
}

describe("validateNewTrip", () => {
  it("accepts a filled-in form", () => {
    expect(validateNewTrip(valid, TODAY)).toEqual({})
    expect(isValid(validateNewTrip(valid, TODAY))).toBe(true)
  })

  it("accepts a one-day trip starting today", () => {
    expect(
      validateNewTrip({ ...valid, startDate: TODAY, endDate: TODAY }, TODAY)
    ).toEqual({})
  })

  it("lists every missing field", () => {
    const errors = validateNewTrip(
      { destination: null, startDate: "", endDate: "", title: "" },
      TODAY
    )

    expect(errors).toEqual({
      destination: "Choose a destination from the list.",
      startDate: "Choose a start date.",
      endDate: "Choose an end date.",
    })
    expect(isValid(errors)).toBe(false)
  })

  it("refuses a start date in the past", () => {
    expect(
      validateNewTrip({ ...valid, startDate: "2026-12-11" }, TODAY)
    ).toEqual({
      startDate: "The start date cannot be in the past.",
    })
  })

  it("refuses an end date before the start date", () => {
    expect(validateNewTrip({ ...valid, endDate: "2026-12-19" }, TODAY)).toEqual(
      {
        endDate: "The end date cannot be before the start date.",
      }
    )
  })

  it("only checks the end date against a chosen start date", () => {
    expect(validateNewTrip({ ...valid, startDate: "" }, TODAY)).toEqual({
      startDate: "Choose a start date.",
    })
  })

  it("refuses a title that is too long, but not one with spaces around it", () => {
    const longest = "a".repeat(MAX_TITLE_LENGTH)

    expect(validateNewTrip({ ...valid, title: ` ${longest} ` }, TODAY)).toEqual(
      {}
    )
    expect(validateNewTrip({ ...valid, title: `${longest}a` }, TODAY)).toEqual({
      title: "The title can be at most 100 characters.",
    })
  })
})

describe("submitHint", () => {
  const hint = (form: NewTripForm) =>
    submitHint(form, validateNewTrip(form, TODAY))

  it("lists everything that is still missing", () => {
    expect(
      hint({ destination: null, startDate: "", endDate: "", title: "" })
    ).toBe(
      "Choose a destination, a start date and an end date to create the trip."
    )
    expect(hint({ ...valid, endDate: "" })).toBe(
      "Choose an end date to create the trip."
    )
  })

  it("asks to fix the problems once nothing is missing", () => {
    expect(hint({ ...valid, endDate: "2026-12-19" })).toBe(
      "Fix the problems above to create the trip."
    )
  })

  it("says nothing once the trip can be created", () => {
    expect(hint(valid)).toBeNull()
  })
})
