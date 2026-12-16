import { describe, expect, it } from "vitest"

import { computeBalances, DELETED_ACCOUNT, settleUp } from "./balances"

const sum = (values: { balance: number }[]) =>
  Math.round(values.reduce((total, v) => total + v.balance * 100, 0))

describe("computeBalances", () => {
  it("splits each expense equally between all members", () => {
    const balances = computeBalances(
      [
        { amount: 90, payerId: "a" },
        { amount: 30, payerId: "b" },
      ],
      ["a", "b", "c"]
    )

    expect(balances).toEqual([
      { userId: "a", balance: 50 },
      { userId: "b", balance: -10 },
      { userId: "c", balance: -40 },
    ])
    expect(sum(balances)).toBe(0)
  })

  it("shares cents that do not divide evenly so the balances add up to zero", () => {
    const balances = computeBalances([{ amount: 10, payerId: "c" }], ["a", "b", "c"])

    expect(balances).toEqual([
      { userId: "a", balance: -3.34 },
      { userId: "b", balance: -3.33 },
      { userId: "c", balance: 6.67 },
    ])
    expect(sum(balances)).toBe(0)
  })

  it("credits a payer who has left the trip on a line of their own, so the balances add up to zero", () => {
    const balances = computeBalances(
      [
        { amount: 20, payerId: "gone" },
        { amount: 10, payerId: "a" },
        { amount: 20, payerId: "gone" },
      ],
      ["a", "b"]
    )

    expect(balances).toEqual([
      { userId: "a", balance: -15 },
      { userId: "b", balance: -25 },
      { userId: "gone", balance: 40, former: true },
    ])
    expect(sum(balances)).toBe(0)
  })

  it("credits payers who deleted their account on one shared line", () => {
    const balances = computeBalances(
      [
        { amount: 20, payerId: null },
        { amount: 10, payerId: "gone" },
        { amount: 5, payerId: null },
      ],
      ["a", "b"]
    )

    expect(balances).toEqual([
      { userId: "a", balance: -17.5 },
      { userId: "b", balance: -17.5 },
      { userId: DELETED_ACCOUNT, balance: 25, former: true },
      { userId: "gone", balance: 10, former: true },
    ])
    expect(sum(balances)).toBe(0)
  })

  it("leaves former members out of the suggested payments", () => {
    const balances = computeBalances(
      [
        { amount: 90, payerId: "gone" },
        { amount: 30, payerId: "a" },
      ],
      ["a", "b", "c"]
    )

    // Shares are 40 each, so every member owes and none of them is owed: what "gone" is owed is
    // settled outside the app, so there is nothing to suggest.
    expect(balances).toEqual([
      { userId: "a", balance: -10 },
      { userId: "b", balance: -40 },
      { userId: "c", balance: -40 },
      { userId: "gone", balance: 90, former: true },
    ])
    expect(settleUp(balances)).toEqual([])
  })

  it("returns nothing for a trip with no members", () => {
    expect(computeBalances([{ amount: 5, payerId: "a" }], [])).toEqual([])
  })

  it("gives everyone zero when there are no expenses", () => {
    expect(computeBalances([], ["a", "b"])).toEqual([
      { userId: "a", balance: 0 },
      { userId: "b", balance: 0 },
    ])
  })
})

describe("settleUp", () => {
  it("says who should pay whom", () => {
    expect(
      settleUp([
        { userId: "a", balance: 50 },
        { userId: "b", balance: -10 },
        { userId: "c", balance: -40 },
      ])
    ).toEqual([
      { from: "c", to: "a", amount: 40 },
      { from: "b", to: "a", amount: 10 },
    ])
  })

  it("splits a debt across several people who are owed", () => {
    expect(
      settleUp([
        { userId: "a", balance: 6.67 },
        { userId: "b", balance: 3.33 },
        { userId: "c", balance: -10 },
      ])
    ).toEqual([
      { from: "c", to: "a", amount: 6.67 },
      { from: "c", to: "b", amount: 3.33 },
    ])
  })

  it("needs no payments when everyone is even", () => {
    expect(settleUp([{ userId: "a", balance: 0 }])).toEqual([])
  })
})
