import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

const THEME = readFileSync(
  new URL("../../../packages/ui/src/styles/globals.css", import.meta.url),
  "utf8"
)

// WCAG 2.1, 1.4.11: what shows that a control has focus needs this contrast with what is next to it.
const MIN_CONTRAST = 3

// What a focus ring can be drawn next to: every page surface, and the fill of the main button.
const SURFACES = [
  "background",
  "card",
  "popover",
  "muted",
  "secondary",
  "accent",
  "primary",
]

type Theme = ":root" | ".dark"

// A colour's relative luminance, from its OKLCH lightness, chroma and hue.
// The numbers are the fixed conversion matrices of the OKLab and sRGB definitions.
function luminance(lightness: number, chroma: number, hue: number): number {
  const angle = (hue * Math.PI) / 180
  const a = chroma * Math.cos(angle)
  const b = chroma * Math.sin(angle)
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  // A colour outside sRGB is cut off at its edges, roughly as a screen shows it.
  const [red, green, blue] = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((value) => Math.min(Math.max(value, 0), 1)) as [number, number, number]
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

// Reads one opaque colour, such as --ring, from a theme in globals.css.
function tokenLuminance(theme: Theme, name: string): number {
  const block = THEME.slice(THEME.indexOf(`\n${theme} {`)).split("\n}")[0]!
  const color = new RegExp(
    `--${name}: oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\);`
  ).exec(block)
  if (!color)
    throw new Error(`--${name} is not an opaque oklch() colour in ${theme}`)
  return luminance(Number(color[1]), Number(color[2]), Number(color[3]))
}

// The WCAG contrast ratio of two luminances, from 1 to 21.
function contrast(first: number, second: number): number {
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

describe.each<Theme>([":root", ".dark"])(
  "the focus ring colour in %s",
  (theme) => {
    it.each(SURFACES)("stands out from --%s", (surface) => {
      const ratio = contrast(
        tokenLuminance(theme, "ring"),
        tokenLuminance(theme, surface)
      )
      expect(ratio).toBeGreaterThanOrEqual(MIN_CONTRAST)
    })
  }
)
