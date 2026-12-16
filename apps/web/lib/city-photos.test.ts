import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createAdminClient } from "@/lib/supabase/admin"
import {
  fakeQuery,
  fakeSupabase,
  type FakeSupabase,
} from "@/lib/testing/fake-supabase"

import { addCityPhoto, findCityPhoto } from "./city-photos"

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }))

const NOW = new Date("2026-12-17T12:00:00Z")
const PARIS = 2988507
const FILE = "La Tour Eiffel.jpg"
const THUMB =
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/Eiffel.jpg/1280px-Eiffel.jpg"
const SOURCE = "https://commons.wikimedia.org/wiki/File:La_Tour_Eiffel.jpg"

type Claim = { rank?: string; mainsnak?: { datavalue?: { value?: unknown } } }
type ImageInfo = {
  thumburl?: string
  descriptionurl?: string
  extmetadata?: object
}

// What Wikimedia answers: the Wikidata entity for the GeoNames id, its photo claims (P18), and the
// photo's Commons page. Leave one out to answer with nothing for that step.
function wikimedia({
  entity = "Q90" as string | null,
  claims = [{ rank: "normal", mainsnak: { datavalue: { value: FILE } } }] as
    Claim[] | null,
  image = {
    thumburl: `${THUMB}?utm_source=commons.wikimedia.org&utm_content=thumbnail`,
    descriptionurl: SOURCE,
    extmetadata: {
      Artist: {
        value:
          '<a href="//commons.wikimedia.org/wiki/User:Yann">Yann &amp; Co</a>',
      },
      LicenseShortName: { value: "CC BY-SA 2.0" },
    },
  } as ImageInfo | null,
} = {}) {
  return vi.fn(async (input: string | URL) => {
    const params = new URL(String(input)).searchParams
    let body: object
    if (params.get("list") === "search") {
      body = { query: { search: entity ? [{ title: entity }] : [] } }
    } else if (params.get("action") === "wbgetclaims") {
      body = claims ? { claims: { P18: claims } } : {}
    } else {
      body = {
        query: { pages: { "123": image ? { imageinfo: [image] } : {} } },
      }
    }
    return new Response(JSON.stringify(body), { status: 200 })
  })
}

let admin: FakeSupabase

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(NOW)
  admin = fakeSupabase()
  vi.mocked(createAdminClient).mockReturnValue(admin as never)
  vi.stubGlobal("fetch", wikimedia())
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// The destination row addCityPhoto reads, then the update it makes.
function destination(row: object | null) {
  const read = fakeQuery({ data: row })
  const update = fakeQuery()
  admin.from.mockReturnValueOnce(read).mockReturnValueOnce(update)
  return { read, update }
}

const paris = { geonames_id: PARIS, image_url: null, image_checked_at: null }

describe("addCityPhoto", () => {
  it("saves the photo of a city that has none, with its credit", async () => {
    const { read, update } = destination(paris)

    await addCityPhoto(5)

    expect(read.calls).toContainEqual(["eq", ["id", 5]])
    expect(update.calls).toEqual([
      [
        "update",
        [
          {
            image_url: THUMB,
            image_credit: "Yann & Co, CC BY-SA 2.0",
            image_source_url: SOURCE,
            image_checked_at: NOW.toISOString(),
          },
        ],
      ],
      ["eq", ["id", 5]],
    ])
    expect(fetch).toHaveBeenCalledTimes(3)
    const [url, init] = vi.mocked(fetch).mock.calls[0]!
    expect(String(url)).toContain("srsearch=haswbstatement%3AP1566%3D2988507")
    expect(init?.headers).toEqual({
      "User-Agent": expect.stringContaining(
        "(https://github.com/makan-karwan/Might-Work)"
      ),
    })
  })

  it("remembers that a city has no photo, so it is not looked up on every trip", async () => {
    vi.stubGlobal("fetch", wikimedia({ entity: null }))
    const { update } = destination(paris)

    await addCityPhoto(5)

    expect(update.calls[0]).toEqual([
      "update",
      [
        {
          image_url: null,
          image_credit: null,
          image_source_url: null,
          image_checked_at: NOW.toISOString(),
        },
      ],
    ])
  })

  it("looks again 30 days after it last found nothing", async () => {
    const { update } = destination({
      ...paris,
      image_checked_at: "2026-11-01T00:00:00Z",
    })

    await addCityPhoto(5)

    expect(update.calls[0]?.[1]).toEqual([
      expect.objectContaining({ image_url: THUMB }),
    ])
  })

  it.each([
    [
      "the city already has a photo",
      { ...paris, image_url: "https://upload.wikimedia.org/a.jpg" },
    ],
    [
      "it looked less than 30 days ago",
      { ...paris, image_checked_at: "2026-12-01T00:00:00Z" },
    ],
    ["the city has no GeoNames id", { ...paris, geonames_id: null }],
    ["there is no such city", null],
  ])("does nothing when %s", async (_case, row) => {
    const { update } = destination(row)

    await addCityPhoto(5)

    expect(fetch).not.toHaveBeenCalled()
    expect(update.calls).toEqual([])
  })

  it("does nothing without the secret key", async () => {
    vi.mocked(createAdminClient).mockReturnValue(null)

    await addCityPhoto(5)

    expect(admin.from).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("saves nothing when Wikimedia cannot be reached, so the next trip tries again", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Too many requests", { status: 429 }))
    )
    const { update } = destination(paris)

    await expect(addCityPhoto(5)).resolves.toBeUndefined()
    expect(update.calls).toEqual([])
  })
})

describe("findCityPhoto", () => {
  it("never uses a photo Wikidata marks as deprecated", async () => {
    vi.stubGlobal(
      "fetch",
      wikimedia({
        claims: [
          { rank: "deprecated", mainsnak: { datavalue: { value: "Old.jpg" } } },
          { rank: "normal", mainsnak: { datavalue: { value: FILE } } },
        ],
      })
    )

    await findCityPhoto(PARIS)

    expect(String(vi.mocked(fetch).mock.calls[2]![0])).toContain(
      `titles=${encodeURIComponent(`File:${FILE}`).replace(/%20/g, "+")}`
    )
  })

  it("gives nothing when the only photo is deprecated", async () => {
    vi.stubGlobal(
      "fetch",
      wikimedia({
        claims: [
          { rank: "deprecated", mainsnak: { datavalue: { value: "Old.jpg" } } },
        ],
      })
    )

    expect(await findCityPhoto(PARIS)).toBeNull()
  })

  it.each(["CC-BY-SA-3.0", "CC-BY-2.5", "CC BY 4.0"])(
    "accepts the licence %s",
    async (licence) => {
      vi.stubGlobal(
        "fetch",
        wikimedia({
          image: {
            thumburl: THUMB,
            descriptionurl: SOURCE,
            extmetadata: {
              Artist: { value: "Jim" },
              LicenseShortName: { value: licence },
            },
          },
        })
      )

      expect(await findCityPhoto(PARIS)).toEqual({
        url: THUMB,
        credit: `Jim, ${licence}`,
        sourceUrl: SOURCE,
      })
    }
  )

  it("prefers the photo Wikidata marks as preferred", async () => {
    vi.stubGlobal(
      "fetch",
      wikimedia({
        claims: [
          { rank: "normal", mainsnak: { datavalue: { value: "Other.jpg" } } },
          { rank: "preferred", mainsnak: { datavalue: { value: FILE } } },
        ],
      })
    )

    await findCityPhoto(PARIS)

    expect(String(vi.mocked(fetch).mock.calls[2]![0])).toContain(
      `titles=${encodeURIComponent(`File:${FILE}`).replace(/%20/g, "+")}`
    )
  })

  it.each([
    ["the city has no photo on Wikidata", { claims: null }],
    ["the photo claim has no file name", { claims: [{ rank: "normal" }] }],
    ["Commons has no such file", { image: null }],
    ["the photo has no resized copy", { image: { descriptionurl: SOURCE } }],
    [
      "the licence is not a free one",
      {
        image: {
          thumburl: THUMB,
          descriptionurl: SOURCE,
          extmetadata: { LicenseShortName: { value: "All rights reserved" } },
        },
      },
    ],
  ])("gives nothing when %s", async (_case, answers) => {
    vi.stubGlobal("fetch", wikimedia(answers as never))

    expect(await findCityPhoto(PARIS)).toBeNull()
  })

  it("gives nothing when Commons answers without pages", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const params = new URL(String(input)).searchParams
        if (params.get("list") === "search")
          return Response.json({ query: { search: [{ title: "Q90" }] } })
        if (params.get("action") === "wbgetclaims") {
          return Response.json({
            claims: { P18: [{ mainsnak: { datavalue: { value: FILE } } }] },
          })
        }
        return Response.json({})
      })
    )

    expect(await findCityPhoto(PARIS)).toBeNull()
  })

  it.each([
    [
      "the uploader's name when Commons only assumes the author",
      "No machine-readable author provided. Duhokamn assumed (based on copyright claims).",
      "Duhokamn, Public domain",
    ],
    [
      "Wikimedia Commons when the author is unknown",
      undefined,
      "Wikimedia Commons, Public domain",
    ],
    [
      "plain text for an author given as HTML",
      "<b>Jim</b> &quot;J&#039;s&quot; &lt;Gordon&gt;",
      'Jim "J\'s" <Gordon>, Public domain',
    ],
  ])("credits %s", async (_case, artist, credit) => {
    vi.stubGlobal(
      "fetch",
      wikimedia({
        image: {
          thumburl: THUMB,
          descriptionurl: SOURCE,
          extmetadata: {
            ...(artist === undefined ? {} : { Artist: { value: artist } }),
            LicenseShortName: { value: "Public domain" },
          },
        },
      })
    )

    expect(await findCityPhoto(PARIS)).toEqual({
      url: THUMB,
      credit,
      sourceUrl: SOURCE,
    })
  })
})
