// Photos of destination cities (issue #56, US-04). The first time a trip goes to a city, the server
// finds the city's photo on Wikimedia Commons and saves it with its credit, so every later trip to
// the city reuses it. Server only, and deliberately not a "use server" file: the browser must not
// be able to call this.

import { createAdminClient } from "@/lib/supabase/admin"

const WIKIDATA_API = "https://www.wikidata.org/w/api.php"
const COMMONS_API = "https://commons.wikimedia.org/w/api.php"
// Wikimedia asks every client to say who it is, with a way to reach its makers; without one,
// requests are throttled after a few cities.
const USER_AGENT =
  "city-photo-lookup/1.0 (https://github.com/makan-karwan/Might-Work)"
const TIMEOUT_MS = 8000
// Wide enough for the trip page header; Commons serves a copy of this width.
const PHOTO_WIDTH = 1280
// A city without a photo is looked up again after this long, in case Wikidata has one by then.
const RETRY_AFTER_MS = 30 * 24 * 60 * 60 * 1000
// Licences that allow showing the photo with a credit. Older uploads write them with hyphens
// ("CC-BY-SA-3.0").
const FREE_LICENCE = /^(CC0|CC[ -]BY(-SA)?[ -]\d|Public domain|PD)/i

export type CityPhoto = { url: string; credit: string; sourceUrl: string }

// Finds and saves the photo of a destination that has none yet. Does nothing when the secret key
// is not set, when the city already has a photo, or when it was looked up recently. Never throws:
// without a photo the app shows the city's colour.
export async function addCityPhoto(destinationId: number): Promise<void> {
  try {
    const admin = createAdminClient()
    if (!admin) return

    const { data: city } = await admin
      .from("destinations")
      .select("geonames_id, image_url, image_checked_at")
      .eq("id", destinationId)
      .maybeSingle()
    if (!city?.geonames_id || city.image_url) return
    if (
      city.image_checked_at &&
      Date.now() - Date.parse(city.image_checked_at) < RETRY_AFTER_MS
    )
      return

    const photo = await findCityPhoto(city.geonames_id)
    await admin
      .from("destinations")
      .update({
        image_url: photo?.url ?? null,
        image_credit: photo?.credit ?? null,
        image_source_url: photo?.sourceUrl ?? null,
        image_checked_at: new Date().toISOString(),
      })
      .eq("id", destinationId)
  } catch {
    // Wikimedia could not be reached: nothing is saved, so the next trip page tries again.
  }
}

// The photo Wikidata gives for the city (property P18), found by the city's GeoNames id (P1566),
// with the author and licence from its Wikimedia Commons page. Null when there is none, or its
// licence is not a free one.
export async function findCityPhoto(
  geonamesId: number
): Promise<CityPhoto | null> {
  const search = await getJson<WikidataSearch>(WIKIDATA_API, {
    action: "query",
    list: "search",
    srsearch: `haswbstatement:P1566=${geonamesId}`,
    srlimit: "1",
  })
  const entity = search.query?.search?.[0]?.title
  if (!entity) return null

  const claims = await getJson<WikidataClaims>(WIKIDATA_API, {
    action: "wbgetclaims",
    entity,
    property: "P18",
  })
  // Wikidata marks an outdated photo as deprecated; never use one of those.
  const images = (claims.claims?.P18 ?? []).filter(
    (claim) => claim.rank !== "deprecated"
  )
  const file = (images.find((claim) => claim.rank === "preferred") ?? images[0])
    ?.mainsnak?.datavalue?.value
  if (typeof file !== "string") return null

  const info = await getJson<CommonsImageInfo>(COMMONS_API, {
    action: "query",
    titles: `File:${file}`,
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: String(PHOTO_WIDTH),
  })
  const image = Object.values(info.query?.pages ?? {})[0]?.imageinfo?.[0]
  const licence = plainText(image?.extmetadata?.LicenseShortName?.value)
  if (!image?.thumburl || !image.descriptionurl || !FREE_LICENCE.test(licence))
    return null

  const author = authorName(plainText(image.extmetadata?.Artist?.value))
  // Commons adds tracking parameters to the link; the photo is the same without them.
  const url = image.thumburl.split("?")[0]!
  return {
    url,
    credit: `${author}, ${licence}`,
    sourceUrl: image.descriptionurl,
  }
}

async function getJson<T>(
  api: string,
  params: Record<string, string>
): Promise<T> {
  const response = await fetch(
    `${api}?${new URLSearchParams({ ...params, format: "json" })}`,
    {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }
  )
  if (!response.ok) throw new Error(`Wikimedia answered ${response.status}`)
  return (await response.json()) as T
}

// When the uploader gave no author, Commons says "No machine-readable author provided. Jane
// assumed (based on copyright claims)."; credit just the name.
function authorName(text: string): string {
  const assumed = text.match(
    /^No machine-readable author provided\. (.+?) assumed\b/
  )
  return assumed?.[1] ?? (text || "Wikimedia Commons")
}

// Commons gives the author as HTML, often a link to their user page.
function plainText(html = ""): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim()
}

type WikidataSearch = { query?: { search?: { title: string }[] } }
type WikidataClaims = {
  claims?: {
    P18?: { rank?: string; mainsnak?: { datavalue?: { value?: unknown } } }[]
  }
}
type CommonsImageInfo = {
  query?: {
    pages?: Record<
      string,
      {
        imageinfo?: {
          thumburl?: string
          descriptionurl?: string
          extmetadata?: Record<string, { value?: string } | undefined>
        }[]
      }
    >
  }
}
