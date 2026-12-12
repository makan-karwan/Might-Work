import Link from "next/link"
import { CompassIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"

import { MY_TRIPS_PATH } from "@/lib/paths"

// For a trip that does not exist or that the person is not a member of (NFR-03): both look the
// same, so nobody can find out which trips exist.
export default function TripNotFound() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CompassIcon />
        </EmptyMedia>
        <EmptyTitle role="heading" aria-level={1}>
          Trip not found
        </EmptyTitle>
        <EmptyDescription>
          It may have been deleted, or you&apos;re not a member of it. Ask the organizer to invite
          you.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild>
          <Link href={MY_TRIPS_PATH}>Go to my trips</Link>
        </Button>
      </EmptyContent>
    </Empty>
  )
}
