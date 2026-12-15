"use server"

// City search for the trip destination (issue #62, US-04). Visitors can search too, so people can
// look around before they register.

import { cleanText, success, unexpectedError, type Result } from "@/lib/result"
import { createClient } from "@/lib/supabase/server"

export type City = { id: number; city: string; country: string; imageUrl: string | null }

const CITY_COLUMNS = "id, city, country, image_url"

// The Create a trip form shows at most this many suggestions.
const MAX_RESULTS = 6
// Read a few more than needed, so cities that start with the text can be moved to the top.
const CANDIDATES = 30
const MAX_QUERY_LENGTH = 100

// Cities whose name contains `query` (ignoring case), with those starting with it first.
// Returns an empty list, not an error, when nothing matches. Pass the city's id to createTrip.
export async function searchCities(query: string): Promise<Result<City[]>> {
  const text = cleanText(query)?.slice(0, MAX_QUERY_LENGTH)
  if (!text) return success([])

  const supabase = await createClient()
  // % and _ are wildcards in a LIKE pattern, so match them literally.
  const pattern = `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`
  const { data, error } = await supabase
    .from("destinations")
    .select(CITY_COLUMNS)
    .ilike("city", pattern)
    .order("city", { ascending: true })
    .limit(CANDIDATES)

  if (error) return unexpectedError(error)

  const lower = text.toLowerCase()
  const startsWith = (row: CityRow) => row.city.toLowerCase().startsWith(lower)
  const sorted = [...data.filter(startsWith), ...data.filter((row) => !startsWith(row))]
  return success(sorted.slice(0, MAX_RESULTS).map(toCity))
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

type CityRow = { id: number; city: string; country: string; image_url: string | null }

function toCity(row: CityRow): City {
  return { id: row.id, city: row.city, country: row.country, imageUrl: row.image_url }
}
