"use client"

import Image from "next/image"
import { useState } from "react"

// The header spans the page.
const HEADER_SIZES = "(min-width: 1152px) 72rem, 100vw"

// Only show the overlay and credit once this URL has loaded successfully.
export function CoverPhoto({
  imageUrl,
  sizes = HEADER_SIZES,
  children,
}: {
  imageUrl: string
  sizes?: string
  children?: React.ReactNode
}) {
  const [status, setStatus] = useState<"loading" | "loaded" | "failed">(
    "loading"
  )
  if (status === "failed") return null

  return (
    <>
      <Image
        src={imageUrl}
        alt=""
        fill
        sizes={sizes}
        className="-z-20 object-cover"
        style={{ opacity: status === "loaded" ? 1 : 0 }}
        onLoad={() => setStatus("loaded")}
        onError={() => setStatus("failed")}
      />
      {status === "loaded" && (
        <>
          <div className="absolute inset-0 -z-10 bg-black/65" aria-hidden />
          {children}
        </>
      )}
    </>
  )
}
