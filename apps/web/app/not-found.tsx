import type { Metadata } from "next"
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

import { MessagePage } from "@/components/message-page"
import { HOME_PATH } from "@/lib/paths"

export const metadata: Metadata = { title: "Page not found" }

// For addresses that lead nowhere (HTTP 404). Next.js prepares this page along with every other one,
// so it must not read cookies or the login: that would stop pages such as the log-in page from being
// prerendered. The home page is a good way on for everyone, as it sends logged-in people to My trips.
export default function NotFound() {
  return (
    <MessagePage>
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CompassIcon />
          </EmptyMedia>
          <EmptyTitle role="heading" aria-level={1}>
            Page not found
          </EmptyTitle>
          <EmptyDescription>
            There is nothing at this address. Check it for typing mistakes, or
            continue from the home page.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link href={HOME_PATH}>Go to the home page</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </MessagePage>
  )
}
