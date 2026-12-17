"use client"

import { useEffect } from "react"
import { TriangleAlertIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"

// Shown instead of a page that failed to load unexpectedly, for example when the database cannot
// be reached. Messages the backend returns are shown on the pages themselves.
export default function PageError({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  // Keep the details in the browser console for whoever is debugging.
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <TriangleAlertIcon />
        </EmptyMedia>
        <EmptyTitle role="heading" aria-level={1}>
          Something went wrong
        </EmptyTitle>
        <EmptyDescription>
          This page could not be loaded. Check your connection, then try again.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button onClick={() => retry()}>Try again</Button>
      </EmptyContent>
    </Empty>
  )
}
