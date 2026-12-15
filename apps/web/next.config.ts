import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  transpilePackages: ["@workspace/ui"],
  // Lets a page answer with HTTP 403 (app/no-access).
  experimental: { authInterrupts: true },
}

export default nextConfig
