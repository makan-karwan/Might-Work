import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

// Shown when a trip does not exist or the user is not a member of it (NFR-03, US-12 AC3).
export default function TripItineraryNotFound() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 px-4 py-12 sm:px-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            <h1>Trip not found</h1>
          </CardTitle>
          <CardDescription>
            This trip does not exist or you do not have access to view its
            itinerary.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link href="/trips">
              <ArrowLeftIcon className="size-3.5" aria-hidden />
              Back to My Trips
            </Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
