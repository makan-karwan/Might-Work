import type { NextConfig } from "next"

// Sent with every response. Stops other sites from showing the app in a frame (clickjacking),
// from making the browser guess content types, and from seeing full page addresses; makes
// browsers use HTTPS. Only frame-ancestors is set as a CSP directive: a full policy could break the app.
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
]

const nextConfig: NextConfig = {
  transpilePackages: ["@workspace/ui"],
  // Lets a page answer with HTTP 403 (app/no-access).
  experimental: { authInterrupts: true },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }]
  },
  // City photos come from Wikimedia Commons (lib/city-photos.ts); only those may be shown.
  images: {
    remotePatterns: ["upload.wikimedia.org", "thumb.wikimedia.org"].map(
      (hostname) => ({
        protocol: "https" as const,
        hostname,
        pathname: "/wikipedia/commons/**",
        search: "",
      })
    ),
  },
}

export default nextConfig
