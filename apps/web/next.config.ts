import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  transpilePackages: ["@workspace/ui"],
  // Lets a page answer with HTTP 403 (app/no-access).
  experimental: { authInterrupts: true },
  // City photos come from Wikimedia Commons (lib/city-photos.ts); only those may be shown.
  images: {
    remotePatterns: ["upload.wikimedia.org", "thumb.wikimedia.org"].map((hostname) => ({
      protocol: "https" as const,
      hostname,
      pathname: "/wikipedia/commons/**",
      search: "",
    })),
  },
}

export default nextConfig
