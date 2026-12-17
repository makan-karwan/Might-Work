import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

// "← My trips" above a page, back to where the person came from.
export function BackLink({
  href,
  children,
}: {
  href: string
  children: React.ReactNode
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="-ms-4 self-start text-muted-foreground"
      asChild
    >
      <Link href={href}>
        <ArrowLeftIcon data-icon="inline-start" />
        {children}
      </Link>
    </Button>
  )
}
