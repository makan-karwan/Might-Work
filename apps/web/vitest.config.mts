import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

// Every line of app logic must be covered by tests (Definition of Done: all tests pass).
const FULL_COVERAGE = 100

export default defineConfig({
  // Lets a test render a component. Next.js needs "preserve" in tsconfig.json, which Vitest cannot run.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      // "server-only" throws outside the Next.js build; tests may import server code.
      "server-only": fileURLToPath(
        new URL("./lib/testing/empty-module.ts", import.meta.url)
      ),
    },
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules", ".next"],
    restoreMocks: true,
    unstubEnvs: true,
    coverage: {
      provider: "v8",
      include: ["lib", "app/api", "proxy.ts"],
      // Generated from the database schema, and shared test helpers: there is no app logic.
      exclude: ["lib/supabase/database.types.ts", "lib/testing/**"],
      thresholds: {
        lines: FULL_COVERAGE,
        functions: FULL_COVERAGE,
        branches: FULL_COVERAGE,
        statements: FULL_COVERAGE,
      },
    },
  },
})
