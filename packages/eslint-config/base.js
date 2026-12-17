import js from "@eslint/js"
import eslintConfigPrettier from "eslint-config-prettier"
import turboPlugin from "eslint-plugin-turbo"
import tseslint from "typescript-eslint"

/**
 * A shared ESLint configuration for the repository.
 *
 * Lints every JS and TS file. typescript-eslint supplies the parser and the
 * TypeScript-aware rules for .ts/.tsx files. Rule violations are reported as
 * errors, so `eslint` exits non-zero and fails CI.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export const config = [
  {
    // ESLint only matches .js/.mjs/.cjs by default; this adds TypeScript.
    files: ["**/*.{js,mjs,cjs,ts,mts,cts,tsx}"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // typescript-eslint treats every file as an ES module; .cjs files use module.exports and require.
    files: ["**/*.cjs"],
    languageOptions: { sourceType: "commonjs" },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  eslintConfigPrettier,
  {
    // A leading underscore marks a parameter that is deliberately unused.
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
    },
  },
  {
    plugins: {
      turbo: turboPlugin,
    },
    rules: {
      "turbo/no-undeclared-env-vars": "error",
    },
  },
  {
    ignores: ["dist/**"],
  },
]
