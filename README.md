Might Work Group Project

**P2 Submission:** [Project Requirements](docs/requirements/P2.docx)

**P3 Submission:** [Project Plan](docs/plan/P3.docx)

**P4 Submission:** [Project Plan](docs/plan/P4.docx)

**Part B Submission:** [Presentation (PDF)](docs/part-b/CSE301_PartB_MightWork.pdf) · [Slides (PPTX)](docs/part-b/CSE301_PartB_mightwork.pptx)

**Alternative Formats Available:**

- [P2 Markdown Version](docs/requirements/P2.md)
- [P2 Detailed Requirements](docs/requirements/README.md)
- [P3 Markdown Version](docs/plan/P3.md)
- [P4 Markdown Version](docs/plan/P4.md)

**Project Overview:**
Rebaz is a collaborative travel planning and itinerary organizer web app.

_Key Features:_

- Trip planning with transport/lodging
- Real-time member collaboration
- Conflict detection
- Expense tracking
- Offline export capability

## Development

The app is a pnpm + Turborepo monorepo with Next.js and shadcn/ui (Radix base, RTL-ready).

- `apps/web` is the Next.js app
- `packages/ui` holds the shared shadcn/ui components, styles and utilities (`@workspace/ui`)
- `packages/eslint-config` and `packages/typescript-config` hold the shared configs

```bash
pnpm install      # install dependencies (Node >= 20.9)
pnpm dev          # start the dev server
pnpm build        # production build
pnpm lint         # lint all packages
pnpm typecheck    # type-check all packages
pnpm test         # run the app unit tests
```

To add a shadcn component (it goes into `packages/ui/src/components`):

```bash
pnpm dlx shadcn@latest add <component> -c apps/web
```

Then import it with `import { Button } from "@workspace/ui/components/button"`.

## Database (Supabase)

The database is a hosted Supabase project (Postgres + Auth). The schema lives in
`supabase/migrations`, starter destinations in `supabase/seed.sql`, and database tests in
`supabase/tests`. The city search covers the world's cities (15,000+ people) from
[GeoNames](https://www.geonames.org) (CC BY 4.0), loaded by a generated migration.

**First-time set-up**

1. Copy `apps/web/.env.example` to `apps/web/.env.local` and paste in the publishable key
   (Supabase dashboard > Project Settings > API Keys).
2. Start the app with `pnpm dev` and open <http://localhost:3000/api/health>. It should say
   `{"status":"ok","database":"connected"}`.

That is all you need to build features. To change the database you also need the Supabase CLI
logged in and linked (ask Makan for access to the project):

```bash
pnpm exec supabase login
pnpm exec supabase link --project-ref ltnsokujwojetgzmssng
```

**Changing the database**

```bash
pnpm exec supabase migration new <name>   # create a new migration file, then write the SQL
pnpm db:push                              # apply new migrations (and the seed) to the project
pnpm db:test                              # run the database tests
pnpm db:types                             # regenerate apps/web/lib/supabase/database.types.ts
pnpm db:cities                            # refresh the cities from GeoNames (writes a new migration)
```

Never edit a migration that has already been pushed; add a new one instead.

**Using it in code**

- Server Components, Server Actions and Route Handlers: `import { createClient } from "@/lib/supabase/server"`
- Client Components do not talk to Supabase directly; they use Server Actions (`apps/web/lib`) or the `/api` route handlers.

The server client acts as the logged-in user, so row level security decides what they can see: a user
can only read or change trips they are a member of (NFR-03). Create trips with
`supabase.rpc("create_trip", ...)` and accept invitations with
`supabase.rpc("accept_invitation", ...)`; the `trip_overview` view gives each trip's status.

**Invitation emails**

Invitations work through their link (`/invitations/<id>`) without any set-up. To also email people
who don't have an account yet:

1. Put the secret key in `apps/web/.env.local` as `SUPABASE_SECRET_KEY` (see `.env.example`), and in
   the hosting provider's environment variables.
2. In the Supabase dashboard, open Authentication > Emails > Invite user and set the link to
   `{{ .SiteURL }}/api/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/invitations`.
3. Set Authentication > URL Configuration > Site URL to the app's address.

**Confirmation emails**

The hosted project asks new users to confirm their email address. Supabase's default "Confirm signup"
template works as it is: the link ends up at `/api/auth/confirm`, which logs the person in and takes
them back to the page they came from, such as an invitation. Supabase only sends people to addresses
it knows, so add the app's address to Authentication > URL Configuration > Redirect URLs, with `/**`
at the end (for example `https://app.example.com/**`).

Keep Authentication > Sign In / Providers > Email > "Confirm email" on, and
`supabase/config.jsonc` has `enable_confirmations: true` to match. With it off, Supabase treats every
new sign-up as confirmed, so anyone could register an address they do not own and take over its
invitations (NFR-03). The database also only shows and accepts invitations for confirmed addresses,
but that is a second line of defence and does not help when the setting is off.

On a local Supabase stack (`supabase start`), emails are not sent: open the email testing server at
<http://127.0.0.1:54324> to find the confirmation link.

Supabase's built-in email service only delivers to the project team's addresses. To email anyone
else, set up custom SMTP (Project Settings > Authentication > SMTP).

## App pages

Trips and invitations (T3, issue #20), the itinerary (T4, issue #22) and expenses (T6, issue #24):

| Page                    | What it shows                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| `/`                     | For visitors: search for a city before logging in (US-04). Anyone logged in goes to My trips      |
| `/trips`                | My trips (US-08): every trip you belong to, and the invitations waiting for you (US-07)           |
| `/trips/new`            | Create a trip (US-05), with the city search (US-04)                                               |
| `/trips/<id>`           | Overview of one trip: its expenses, its itinerary, and Invite members for the organizer (US-06)   |
| `/trips/<id>/itinerary` | The full itinerary, day by day (US-09 to US-14)                                                   |
| `/trips/<id>/expenses`  | Record shared expenses (US-17) and see who owes whom (US-18)                                      |
| `/invitations`          | Your invitations. The invitation email leads here, and new users choose a name and password first |
| `/invitations/<id>`     | One invitation, with Accept (US-07). This is the link people are sent                             |

On every other page, anyone who is not logged in is sent to `/accounts?next=<page>`. After logging in
or registering, the accounts page goes to `safeNextPath(next)` from `apps/web/lib/paths.ts`, so people
come back to the invitation they opened (US-07), also when they have to confirm their email first.
`safeNextPath` only allows pages on this site.

The three trip pages share the tabs in `components/trip/trip-nav.tsx`: add new trip pages there.

Opening a trip you are not on, or one that does not exist, answers with HTTP 403 and "Trip not found"
(NFR-03). `apps/web/lib/supabase/proxy.ts` decides this before the page starts loading.

The pages use shadcn/ui components from the registry (in `packages/ui/src/components`).

## Tests

Every change must keep all tests passing (see the coding standard).

**App unit tests** (Vitest, in `apps/web`, next to the code they test as `*.test.ts`):

```bash
pnpm test                                  # run all app tests
pnpm --filter web test:coverage            # run them with a coverage report
```

The coverage run fails if any line, branch or function in `apps/web/lib`, `apps/web/app/api`
or `apps/web/proxy.ts` is not tested. Open `apps/web/coverage/index.html` to see what is missing.

**Database tests** (pgTAP, in `supabase/tests/database`): one file per area (profiles, trips,
invitations, itinerary items, expenses, change log, trip overview, account deletion, schema).
Each file includes `_setup.psql`, which creates four users (Alice organizes a trip, Bob is a
member, Carol is invited, Eve is a stranger) and a `pg_temp.act_as(user_id, email)` helper to
run statements as that user. Everything is rolled back, so no test data is left behind.

```bash
pnpm db:test   # runs against the linked project; the CLI asks you to confirm first
```

## Continuous integration

Every pull request to `main` runs two GitHub Actions checks (`.github/workflows/ci.yml`):

- **App checks**: lint, type-check, unit tests with the 100% coverage threshold, and a production build.
- **Database tests**: starts a throwaway local Supabase database, applies every migration and the
  seed data, then runs all pgTAP tests. It never touches the hosted project.

The `main` branch ruleset requires both checks to pass (and one approving review) before a pull
request can be merged. To run the database tests the same way on your machine (needs Docker):

```bash
pnpm exec supabase db start && pnpm exec supabase test db
```
