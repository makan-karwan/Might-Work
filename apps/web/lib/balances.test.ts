import { describe, expect, it } from "vitest"

import {
  computeBalances,
  DELETED_ACCOUNT,
  membersWhoHadJoined,
  settleUp,
  sharingMembers,
} from "./balances"

const members = (...ids: string[]) => ids.map((id) => ({ id }))
const sum = (values: { balance: number }[]) =>
  Math.round(values.reduce((total, v) => total + v.balance * 100, 0))

describe("computeBalances", () => {
  it("splits each expense equally between all members", () => {
    const balances = computeBalances(
      [
        { amount: 90, payerId: "a" },
        { amount: 30, payerId: "b" },
      ],
      members("a", "b", "c")
    )

    expect(balances).toEqual([
      { userId: "a", balance: 50 },
      { userId: "b", balance: -10 },
      { userId: "c", balance: -40 },
    ])
    expect(sum(balances)).toBe(0)
  })

  it("shares cents that do not divide evenly so the balances add up to zero", () => {
    const balances = computeBalances(
      [{ amount: 10, payerId: "c" }],
      members("a", "b", "c")
    )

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
      members("a", "b")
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
      members("a", "b")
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
      members("a", "b", "c")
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

  describe("members who joined after an expense", () => {
    const early = { id: "a", joinedAt: "2026-12-01T10:00:00Z" }
    const alsoEarly = { id: "b", joinedAt: "2026-12-01T10:00:00Z" }
    const late = { id: "c", joinedAt: "2026-12-02T10:00:00Z" }
    const dinner = {
      amount: 100,
      payerId: "a",
      createdAt: "2026-12-01T20:00:00Z",
    }

    it("owe nothing for it", () => {
      const balances = computeBalances([dinner], [early, alsoEarly, late])

      expect(balances).toEqual([
        { userId: "a", balance: 50 },
        { userId: "b", balance: -50 },
        { userId: "c", balance: 0 },
      ])
      expect(settleUp(balances)).toEqual([{ from: "b", to: "a", amount: 50 }])
    })

    it("share only the expenses recorded after they joined", () => {
      const lunch = {
        amount: 90,
        payerId: "c",
        createdAt: "2026-12-03T12:00:00Z",
      }
      const balances = computeBalances(
        [dinner, lunch],
        [early, alsoEarly, late]
      )

      // Dinner is split between a and b; lunch between all three.
      expect(balances).toEqual([
        { userId: "a", balance: 50 - 30 },
        { userId: "b", balance: -50 - 30 },
        { userId: "c", balance: 60 },
      ])
      expect(sum(balances)).toBe(0)
    })

    it("count as sharing an expense recorded at the moment they joined", () => {
      const balances = computeBalances(
        [{ ...dinner, createdAt: late.joinedAt }],
        [early, late]
      )

      expect(balances).toEqual([
        { userId: "a", balance: 50 },
        { userId: "c", balance: -50 },
      ])
    })

    it("compare times, not text, so fractional seconds do not matter", () => {
      const balances = computeBalances(
        [{ ...dinner, createdAt: "2026-12-01T10:00:00.5+00:00" }],
        [
          { id: "a", joinedAt: "2026-12-01T10:00:00+00:00" },
          { id: "b", joinedAt: "2026-12-01T10:00:00.25+00:00" },
          { id: "c", joinedAt: "2026-12-01T10:00:00.75+00:00" },
        ]
      )

      expect(balances.map((b) => b.balance)).toEqual([50, -50, 0])
    })

    it("give the extra cents to the first members who share the expense", () => {
      const balances = computeBalances(
        [{ amount: 10, payerId: "a", createdAt: "2026-12-02T00:00:00Z" }],
        [
          { id: "x", joinedAt: "2026-12-03T00:00:00Z" },
          { id: "a", joinedAt: "2026-12-01T00:00:00Z" },
          { id: "b", joinedAt: "2026-12-01T00:00:00Z" },
          { id: "c", joinedAt: "2026-12-01T00:00:00Z" },
        ]
      )

      expect(balances).toEqual([
        { userId: "x", balance: 0 },
        { userId: "a", balance: 6.66 },
        { userId: "b", balance: -3.33 },
        { userId: "c", balance: -3.33 },
      ])
      expect(sum(balances)).toBe(0)
    })

    it("fall back to everyone sharing when no current member had joined yet", () => {
      // The people who were on the trip have left; only newer members remain.
      const balances = computeBalances(
        [{ amount: 90, payerId: "gone", createdAt: "2026-12-01T20:00:00Z" }],
        [late, { id: "d", joinedAt: "2026-12-04T10:00:00Z" }]
      )

      expect(balances).toEqual([
        { userId: "c", balance: -45 },
        { userId: "d", balance: -45 },
        { userId: "gone", balance: 90, former: true },
      ])
      expect(sum(balances)).toBe(0)
    })

    it("still credit a former payer and leave them out of suggested payments", () => {
      const balances = computeBalances(
        [{ ...dinner, payerId: "gone" }],
        [early, alsoEarly, late]
      )

      expect(balances).toEqual([
        { userId: "a", balance: -50 },
        { userId: "b", balance: -50 },
        { userId: "c", balance: 0 },
        { userId: "gone", balance: 100, former: true },
      ])
      expect(sum(balances)).toBe(0)
      expect(settleUp(balances)).toEqual([])
    })

    it("always add up to zero", () => {
      const members = [
        early,
        alsoEarly,
        late,
        { id: "d", joinedAt: "2026-12-05T00:00:00Z" },
      ]
      const expenses = [
        { amount: 0.01, payerId: "a", createdAt: "2026-12-01T20:00:00Z" },
        { amount: 10, payerId: "c", createdAt: "2026-12-02T20:00:00Z" },
        { amount: 33.33, payerId: "gone", createdAt: "2026-12-04T20:00:00Z" },
        { amount: 99.99, payerId: null, createdAt: "2026-12-06T20:00:00Z" },
      ]

      expect(sum(computeBalances(expenses, members))).toBe(0)
    })
  })

  it("returns nothing for a trip with no members", () => {
    expect(computeBalances([{ amount: 5, payerId: "a" }], [])).toEqual([])
  })

  it("gives everyone zero when there are no expenses", () => {
    expect(computeBalances([], members("a", "b"))).toEqual([
      { userId: "a", balance: 0 },
      { userId: "b", balance: 0 },
    ])
  })
})

describe("sharingMembers", () => {
  const early = { id: "a", name: "A", joinedAt: "2026-12-01T10:00:00Z" }
  const late = { id: "b", name: "B", joinedAt: "2026-12-01T10:00:00.75+00:00" }
  const later = { id: "c", name: "C", joinedAt: "2026-12-04T10:00:00+00:00" }
  // As text this sorts before the time A joined, but it is half a second later.
  const expense = { createdAt: "2026-12-01T10:00:00.5+00:00" }

  it("returns the members who had joined when the expense was recorded", () => {
    expect(membersWhoHadJoined(expense, [early, late, later])).toEqual([early])
    expect(sharingMembers(expense, [early, late, later])).toEqual([early])
  })

  it("returns everyone when none of the current members had joined yet", () => {
    expect(membersWhoHadJoined(expense, [late, later])).toEqual([])
    expect(sharingMembers(expense, [late, later])).toEqual([late, later])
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
