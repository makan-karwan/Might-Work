# Our Coding Standard

## Code (product standard)

- We follow the **Airbnb JavaScript / TypeScript Style Guide**, enforced with strict TypeScript (`tsc --noEmit`), ESLint (`@eslint/js`, Next.js Core Web Vitals, React Hooks) and Prettier (2-space indent, double quotes, no semicolons)
- Naming: `UPPER_SNAKE_CASE` for constants, `PascalCase` for React components and TypeScript types, `camelCase` for functions and variables, `kebab-case` for TypeScript/React files, and `snake_case` for SQL tables, columns and functions
- Meaningful names, one clear responsibility per function, and no copy-pasted logic
- No magic numbers, and no `if` nested more than 2 levels (use early returns)
- Functions and non-obvious blocks have a short comment explaining what they do and why

## Git & CI (process standard)

- Never commit directly to `main`
- One new branch per feature or fix: `feature/<short-name>` or `fix/<short-name>`
- Commit messages start with an imperative verb: `Add`, `Fix`, `Update`
- Merge into `main` only through a peer-reviewed pull request
- All CI checks (lint, Prettier formatting (`pnpm format:check`; `pnpm format` fixes it), type-check, 100% unit-test coverage on `apps/web/lib`, `apps/web/app/api` and `proxy.ts`, pgTAP database tests, and production build) must pass before a PR is merged
