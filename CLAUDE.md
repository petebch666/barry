@AGENTS.md

# Barry — Claude Code Instructions

## Repository layout

The git root and Expo project root are both the repo root (`~/Documents/Coding/barry` on the current macOS dev machine).

- Run **all commands** (npm / expo / jest / git / supabase) from the repo root

## Essential commands

```bash
# Start
npm start

# Test (Jest 29 — do NOT upgrade to 30, breaks jest-expo 56)
npm test
npm run test:watch

# Deno Edge Function tests
deno test supabase/functions/check-vote-majority/check-vote-majority.test.ts
deno test supabase/functions/fetch-nearby-places/fetch-nearby-places.test.ts
deno test supabase/functions/notify-ping-cancelled/notify-ping-cancelled.test.ts
deno test supabase/functions/notify-rsvp-change/notify-rsvp-change.test.ts
deno test supabase/functions/notify-time/notify-time.test.ts
deno test supabase/functions/_shared/

# DB/RLS tests
npx supabase start
npx supabase test db

# Type generation (run after every migration)
npx supabase gen types typescript --linked > src/types/database.types.ts

# DB migrations
npx supabase db push

# EAS builds
eas build --platform android --profile development    # sideload APK
eas build --platform ios     --profile development    # needs Apple UDID
eas build --platform all     --profile production
```

## Dependency installs

Always use `--legacy-peer-deps` for any npm install that is not an Expo-managed package:

```bash
npm install <pkg> --legacy-peer-deps --save-dev
```

expo-managed packages (react-native-*, expo-*) use `npx expo install` — no flag needed.

## Architecture

```
app/            Expo Router file-based routes
src/components/ Shared UI (Card, Button, Icon, GlassSurface, TimePicker…)
src/hooks/      React Query hooks — one file per domain (useGroups, usePings, useRsvps, usePlaces, useVotes, useTimeSuggestions, useProfile, useFeedback, usePushToken…)
src/lib/        Supabase client singleton (PKCE, AsyncStorage session), theme, accessibility, header options
src/schemas/    Zod schemas + inferred TypeScript types (single source of truth)
src/types/      database.types.ts — regenerated from Supabase; do not hand-edit
src/utils/      Pure functions (barycenter, answers, meetupTime, …)
supabase/
  migrations/   001_init_schema … 028_time_suggestions (numbered; one per change)
  functions/    Deno Edge Functions (called by database triggers or cron, never by the client)
  tests/        rls.sql (pgTAP)
```

## Design

Follow `docs/DESIGN.md` (Apple Liquid Glass rules, native tabs and headers, `ScreenScroll`, `HeaderButton`) for any UI work.

## Code conventions

- **TypeScript strict mode** — `strict: true` in tsconfig; no `any`, no non-null assertions without a comment explaining why
- **Zod at all boundaries** — validate webhook payloads in Edge Functions; validate user input before DB writes
- **Path alias** — always import with `@/` (maps to `src/`), never with relative `../../`
- **One hook per domain** — hooks own all Supabase calls for their domain; screens never call `supabase` directly
- **React Query for all async state** — no `useState` + `useEffect` for data fetching; use `useQuery` / `useMutation`
- **Realtime channels** — always call `supabase.removeChannel(channel)` on unmount; call `supabase.removeAllChannels()` on sign-out
- **Comments** — only write a comment when the WHY is non-obvious; no what-comments, no docstrings on self-explanatory functions
- **No premature abstraction** — three similar lines is better than a premature helper

## Security rules — non-negotiable

1. **Service role key never on the client.** It exists only in Edge Function environment variables. The client uses the anon key only.
2. **RLS on every table, no exceptions.** A new table ships in a new numbered migration with RLS enabled and its policies (002 is already applied in production, so editing it changes nothing), plus pgTAP tests in `supabase/tests/rls.sql`.
3. **Place data comes from OpenStreetMap only** — via Geoapify (a hosted OSM provider; `GEOAPIFY_API_KEY` is an Edge Function secret, never in the client or git), with the public Overpass and Nominatim services as fallbacks (`supabase/functions/_shared/osm.ts`). The public services block Supabase's servers (406/403), which is why Geoapify is primary. Do not re-introduce Google Places API.
4. **PKCE flow** — `flowType: 'pkce'` must remain set in `src/lib/supabase.ts`. Do not switch to `implicit`.
5. **Location data minimal retention** — `rsvps.latitude` and `rsvps.longitude` are nullified by pg_cron after a ping reaches a terminal state. Do not add queries that persist or export location beyond the ping lifecycle.
6. **Input validation** — all user-supplied text must pass through the relevant Zod schema before any DB write. Max lengths are enforced at both schema and DB level.

## Testing requirements

Every new feature must ship with:
- **Unit tests** for any pure logic (utils, schema parsing, vote counting)
- **Hook tests** with a mocked Supabase client if the hook contains non-trivial branching
- **Deno tests** for any new Edge Function with significant business logic
- **pgTAP tests** for any new RLS policy

Tests live in:
- `src/**/__tests__/` — unit tests (Jest)
- `tests/integration/` — integration tests (Jest + local Supabase)
- `supabase/functions/<name>/<name>.test.ts` — Deno Edge Function tests
- `supabase/tests/rls.sql` — pgTAP

## Known pitfalls

- **Jest 30 breaks jest-expo 56** — `clearMocksOnScope is not a function`. Stay on Jest 29.
- **`testPathPattern` is a CLI flag**, not a jest config key — use `testMatch` in package.json instead.
- **Expo Go does not work** — `react-native-webview`, push notifications, and OAuth all require a custom EAS dev build.
- **EAS project ID is required for push tokens** — `getExpoPushTokenAsync` silently returns null without it. Run `eas build:configure` first.
- **`npx supabase init` exit code 1** — this is a PostHog analytics timeout, not an actual failure. Check that `supabase/config.toml` was created; if it was, proceed normally.
- **Apple Sign In only works on a physical device** — cannot be tested in simulator.
- **macOS + iOS** — only the Xcode Command Line Tools are installed (no full Xcode.app), so iOS builds still go through EAS. Installing Xcode would enable local builds (`npx expo run:ios`) and the iOS Simulator. For EAS dev builds on a physical device, register the device UDID in the Apple Developer portal first.
- **Unqualified columns in RLS subqueries** — in `EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = group_id)` the bare `group_id` binds to `gm`, so the check is always true (this shipped in 002 and was fixed in 016). Use the SECURITY DEFINER helpers (`is_group_member`, `is_group_admin`) or qualify with the outer table name.
- **pgTAP on macOS** — Docker comes from Colima (`colima start`), then `npx supabase start` and `npx supabase test db`. The basejump helpers are vendored in `supabase/tests/000_test_helpers.sql` (never in migrations). Seed fixture rows as `tests.authenticate_as_service_role()`: `INSERT ... SELECT` through RLS silently inserts zero rows.
- **pg_cron availability** — the triggers migration registers cron jobs conditionally (`IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')`). Enable pg_cron in the Supabase Dashboard under Database → Extensions before running migrations in production.
- **pg_net + Vault for cron-triggered Edge Functions** — `011_finalize_vote_cron.sql` calls `finalize-ping-vote` on a schedule via `net.http_post`. This needs the `pg_net` extension enabled (Database → Extensions) and the project URL + service-role key stored as Vault secrets (`project_url`, `service_role_key`) via the SQL editor — migrations can't create these secrets themselves.
