import type { Metadata } from "next"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

import { BackLink } from "@/components/back-link"
import { CreateTripForm } from "@/components/trips/create-trip-form"
import { MY_TRIPS_PATH, NEW_TRIP_PATH } from "@/lib/paths"
import { requireUser } from "@/lib/session"

export const metadata: Metadata = { title: "New trip" }

// Create a trip (US-05) to a destination found with the city search (US-04).
export default async function NewTripPage() {
  await requireUser(NEW_TRIP_PATH)

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <BackLink href={MY_TRIPS_PATH}>My trips</BackLink>
      <Card>
        <CardHeader>
          <CardTitle role="heading" aria-level={1}>
            Create a trip
          </CardTitle>
          <CardDescription>
            Choose where you&apos;re going and when. You can invite people as soon as the trip is
            created.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateTripForm />
        </CardContent>
      </Card>
    </div>
  )
}
