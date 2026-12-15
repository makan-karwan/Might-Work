// Server-side data loader for the shared trip itinerary page (T4, issue #22).

import { listItems, type ItineraryItem } from "@/lib/itinerary"
import { failure, success, type Result } from "@/lib/result"
import { getTrip, type TripDetails } from "@/lib/trips"

export type ItineraryPageData = {
  trip: TripDetails
  items: ItineraryItem[]
}

const LOAD_ERROR =
  "Could not load the itinerary. Please reload the page to try again."

// Loads the trip summary and its itinerary items in parallel; backend helpers enforce membership.
export async function loadItineraryPageData(
  tripId: string
): Promise<Result<ItineraryPageData>> {
  try {
    const [tripResult, itemsResult] = await Promise.all([
      getTrip(tripId),
      listItems(tripId),
    ])

    if (!tripResult.ok) return tripResult
    if (!itemsResult.ok) return itemsResult

    return success({ trip: tripResult.data, items: itemsResult.data })
  } catch {
    return failure(LOAD_ERROR)
  }
}
