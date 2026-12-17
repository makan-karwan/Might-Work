"use client"

import { AppDocument } from "@/components/app-document"

import RootError from "./error"

// Shown when the root layout itself fails, which no other error page can catch. It replaces that
// layout, so it brings its own document, and its own title because it cannot export metadata.
export default function GlobalError(
  props: React.ComponentProps<typeof RootError>
) {
  return (
    <AppDocument>
      <title>Something went wrong · Rebaz</title>
      <RootError {...props} />
    </AppDocument>
  )
}
