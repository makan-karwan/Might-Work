"use server"

// City search for the trip destination (issue #62, US-04). Visitors can search too, so people can
// look around before they register. The cities are the world's cities from GeoNames.

import { cleanText, success, unexpectedError, type Result } from "@/lib/result"
import { createClient } from "@/lib/supabase/server"

// `region` is the state or province, to tell apart cities with the same name (Springfield,
// Illinois and Springfield, Missouri). Null for a few cities GeoNames has no region for.
export type City = {
  id: number
  city: string
  country: string
  region: string | null
  // The city's photo (issue #56) and the credit to show with it, linking to imageSourceUrl.
  imageUrl: string | null
  imageCredit: string | null
  imageSourceUrl: string | null
}

const CITY_COLUMNS =
  "id, city, country, region, image_url, image_credit, image_source_url"

// The Create a trip form shows at most this many suggestions.
const MAX_RESULTS = 6
const MAX_QUERY_LENGTH = 100

// Cities whose name contains `query`, ignoring case and accents: those starting with it first,
// then bigger cities (search_cities in the database). Returns an empty list, not an error, when
// nothing matches. Pass the city's id to createTrip.
export async function searchCities(query: string): Promise<Result<City[]>> {
  const text = cleanText(query)?.slice(0, MAX_QUERY_LENGTH)
  if (!text) return success([])

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("search_cities", {
    p_query: text,
    p_limit: MAX_RESULTS,
  })

  if (error) return unexpectedError(error)
  return success(data.map(toCity))
}

// One city, for a link that already says where to go. Null when there is no such city or it cannot
// be loaded: the person can still search for one.
export async function getCity(id: number): Promise<City | null> {
  if (!Number.isSafeInteger(id)) return null

  const supabase = await createClient()
  const { data } = await supabase
    .from("destinations")
    .select(CITY_COLUMNS)
    .eq("id", id)
    .maybeSingle()
  return data && toCity(data)
}

type CityRow = {
  id: number
  city: string
  country: string
  region: string | null
  image_url: string | null
  image_credit: string | null
  image_source_url: string | null
}

function toCity(row: CityRow): City {
  return {
    id: row.id,
    city: row.city,
    country: row.country,
    region: row.region,
    imageUrl: row.image_url,
    imageCredit: row.image_credit,
    imageSourceUrl: row.image_source_url,
  }
}
