import { describe, expect, it } from "vitest"

import { entryPersonName } from "./change-log-display"

describe("entryPersonName", () => {
  it("uses the person's own name whenever it can be read", () => {
    expect(
      entryPersonName({
        action: "item_added",
        itemTitle: "Museum",
        userName: "Sara",
      })
    ).toBe("Sara")
    // Someone who left but is still on another trip with the reader, and has since changed their name.
    expect(
      entryPersonName({
        action: "member_left",
        itemTitle: "Carol",
        userName: "Carol Smith",
      })
    ).toBe("Carol Smith")
  })

  it("uses the name stored with the entry for a member who left", () => {
    expect(
      entryPersonName({
        action: "member_left",
        itemTitle: "carol",
        userName: null,
      })
    ).toBe("carol")
  })

  it("starts the sentence with a capital once the member's account is deleted", () => {
    expect(
      entryPersonName({
        action: "member_left",
        itemTitle: "a former member",
        userName: null,
      })
    ).toBe("A former member")
  })

  it.each([
    ["item_added", "Museum"],
    ["trip_edited", "Weekend in Paris"],
    ["invitation_withdrawn", "an invitation"],
    // Only "left the trip" names the person; a title here must never be shown as one.
    ["member_joined", "a former member"],
    ["member_invited", "sam@example.com"],
  ] as const)(
    "says Deleted user for %s when the person cannot be read",
    (action, itemTitle) => {
      expect(entryPersonName({ action, itemTitle, userName: null })).toBe(
        "Deleted user"
      )
    }
  )
})
