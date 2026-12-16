"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { ArrowLeftIcon, PrinterIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

import { printWhenReady } from "@/lib/itinerary-export"

// The bar above the printable itinerary (US-19). It opens the print dialog as soon as the page is
// ready, so exporting takes one click on the itinerary plus "Save" in the dialog, and lets the
// person open the dialog again. It is left out of the printed file, so it follows the app's light or
// dark theme like any other screen; only the printable itinerary below it is always black on white.
export function PrintToolbar({ backHref }: { backHref: string }) {
  const opened = useRef(false)

  // Open the dialog once, even when React runs effects twice in development.
  useEffect(() => {
    if (opened.current) return
    opened.current = true
    void printWhenReady(window)
  }, [])

  return (
    <div className="border-b bg-background text-foreground print:hidden">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-6 py-3">
        <Button
          variant="ghost"
          size="sm"
          className="-ms-3 text-muted-foreground"
          asChild
        >
          <Link href={backHref}>
            <ArrowLeftIcon data-icon="inline-start" />
            Back to itinerary
          </Link>
        </Button>
        <p className="text-sm text-muted-foreground">
          Choose <strong className="font-semibold">Save as PDF</strong> as the
          printer to keep a copy that opens offline.
        </p>
        <Button size="sm" onClick={() => void printWhenReady(window)}>
          <PrinterIcon data-icon="inline-start" />
          Save as PDF
        </Button>
      </div>
    </div>
  )
}
