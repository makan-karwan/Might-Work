import type { Metadata } from "next"

import { Toaster } from "@workspace/ui/components/sonner"
import { TooltipProvider } from "@workspace/ui/components/tooltip"
import { AppDocument } from "@/components/app-document"

export const metadata: Metadata = {
  title: { default: "Rebaz", template: "%s · Rebaz" },
  description: "Plan trips together: one shared itinerary for the whole group.",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <AppDocument>
      <TooltipProvider>{children}</TooltipProvider>
      <Toaster position="bottom-right" />
    </AppDocument>
  )
}
