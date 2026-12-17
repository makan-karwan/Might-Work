import { cn } from "@workspace/ui/lib/utils"

import { isWebLink } from "@/lib/web-link"

// The backend stores "author, licence". Split at the last comma because names can contain commas.
// Returning null also tells the cover to keep its colour instead of showing an uncredited image.
export function photoCredit(
  credit: string | null,
  className: string,
  sourceUrl?: string | null
) {
  const text = credit?.trim()
  if (!text) return null
  const separator = text.lastIndexOf(",")
  if (separator < 1 || !text.slice(separator + 1).trim()) return null

  const styles = cn("text-xs wrap-anywhere", className)
  const source = sourceUrl?.trim()
  if (!source || !isWebLink(source)) {
    return <span className={styles}>Photo: {text}</span>
  }
  return (
    <a
      href={source}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(styles, "underline underline-offset-2")}
    >
      Photo: {text}
    </a>
  )
}
