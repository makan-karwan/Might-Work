"use server"

// City search for the trip destination (issue #62, US-04).

import { cleanText, failure, NOT_LOGGED_IN, success, unexpectedError, type Result } from "@/lib/result"
import { createClient } from "@/lib/supabase/server"
import { getUserId } from "@/lib/trip-access"

export type City = { id: number; city: string; country: string }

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
  if (!(await getUserId(supabase))) return failure(NOT_LOGGED_IN)

  // % and _ are wildcards in a LIKE pattern, so match them literally.
  const pattern = `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`
  const { data, error } = await supabase
    .from("destinations")
    .select("id, city, country")
    .ilike("city", pattern)
    .order("city", { ascending: true })
    .limit(CANDIDATES)

  if (error) return unexpectedError(error)

  const lower = text.toLowerCase()
  const startsWith = (city: City) => city.city.toLowerCase().startsWith(lower)
  const sorted = [...data.filter(startsWith), ...data.filter((city) => !startsWith(city))]
  return success(sorted.slice(0, MAX_RESULTS))
}
