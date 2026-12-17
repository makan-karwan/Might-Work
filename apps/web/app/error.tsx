"use client"

import { MessagePage } from "@/components/message-page"

import PageError from "./(app)/error"

// The same message as app/(app)/error.tsx, for errors that page cannot catch: in the frame around it
// (such as the header), and on the pages outside that frame. It needs a frame of its own here.
export default function RootError(
  props: React.ComponentProps<typeof PageError>
) {
  return (
    <MessagePage>
      <PageError {...props} />
    </MessagePage>
  )
}
