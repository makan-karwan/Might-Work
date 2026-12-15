import { describe, expect, it } from "vitest"

import { isWebLink } from "./web-link"

describe("isWebLink", () => {
  it.each([
    "https://example.com/booking?ref=1#top",
    "http://example.com",
    "HTTPS://Example.org",
    "https://hotel.example.co.uk:8080/room",
    "https://192.168.0.1/guide",
  ])("accepts %s", (link) => {
    expect(isWebLink(link)).toBe(true)
  })

  it.each([
    "https:example.org",
    "https:/example.org",
    "https:///example.org",
    "http:example.org",
    "https:\\\\example.org",
    "https://",
    "https://example",
    "https://.",
    "https://example..org",
    "https://exa mple.org",
    "example.org",
    "www.example.org",
    "javascript:alert(1)",
    "ftp://example.com/file",
    "not a link",
    "",
  ])("refuses the incomplete or unsafe link %j", (link) => {
    expect(isWebLink(link)).toBe(false)
  })
})
