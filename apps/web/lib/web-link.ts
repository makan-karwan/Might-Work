// Which web links an itinerary item can have (US-14). The form, the item card and the server all use
// this one check, so they always agree.

export const INVALID_LINK =
  "Enter a full web link, such as https://example.com."

// new URL() quietly repairs "https:example.org", but a browser opens that as a page on our own site,
// so the "//" and the start of a name have to be there. This also refuses "javascript:..." links.
const LINK_START = /^https?:\/\/[^/]/i
// At least two parts with a dot in between, such as "example.org".
const FULL_HOST_NAME = /^[^.]+(\.[^.]+)+$/

export function isWebLink(value: string): boolean {
  if (!LINK_START.test(value)) return false
  try {
    return FULL_HOST_NAME.test(new URL(value).hostname)
  } catch {
    return false
  }
}
