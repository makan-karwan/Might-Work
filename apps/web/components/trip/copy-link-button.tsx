"use client"

import { useState } from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@workspace/ui/components/button"

import { invitationUrl } from "@/lib/paths"

// How long the button says "Copied" before going back to "Copy link".
const COPIED_MS = 2000

// Copies an invitation's link, to send it by hand (US-06): useful when no email was sent, or
// when the person would rather get it in a chat.
export function CopyLinkButton({
  invitationId,
  email,
}: {
  invitationId: string
  email: string
}) {
  const [copied, setCopied] = useState(false)

  // Copies the link. If the browser refuses, the toast shows the link to copy by hand.
  async function copy() {
    const link = invitationUrl(window.location.origin, invitationId)
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      toast.success(`Invitation link for ${email} copied`)
      setTimeout(() => setCopied(false), COPIED_MS)
    } catch {
      toast.error(`Could not copy the link. Send this to ${email}: ${link}`)
    }
  }

  return (
    <Button type="button" variant="ghost" size="xs" onClick={copy}>
      {copied ? (
        <CheckIcon data-icon="inline-start" />
      ) : (
        <CopyIcon data-icon="inline-start" />
      )}
      {copied ? "Copied" : "Copy link"}
      <span className="sr-only"> for {email}</span>
    </Button>
  )
}
