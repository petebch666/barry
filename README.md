# Barry

A social meetup coordination app for iOS and Android.

Send a **ping** to a group of friends ("anyone for a drink tonight?"), let everyone RSVP, and let the app figure out where to meet. Barry computes the **geographic barycenter** of all members who are in and suggests nearby venues from OpenStreetMap. The group votes — with an optional vote timer so early agreement can't lock out slower voters — and everyone gets a push notification once a venue is confirmed.

Beyond meetups, Barry is also about **recommending your favorite places to your friends** — the **Places** tab turns each user's saved-places list into a group-shared feed with lightweight ratings, so "you have to try this place" becomes something the app actually helps with.

---

## How it works

1. **Ping** — send a ping to one of your groups with a message, an optional time, and an optional **vote timer** (15m/30m/1h/2h)
2. **RSVP** — members respond in/out/maybe; "in" members say how they'll travel (public transport, bike, walk or car; the last choice is remembered) and can optionally share their current location
3. **Barycenter** — the app computes the arithmetic mean of all "in" members' locations
4. **When** — the pinger can set a time when sending the ping or later. Anyone else can **suggest another time** (one suggestion each, which they can change or withdraw); the pinger is notified and picks one, and everyone who answered is notified of the new time. Notifications describe the change relative to the old time ("30 min later"), since the server doesn't know anyone's time zone
5. **Venue suggestions** — OpenStreetMap `restaurant`/`bar` venues (800 m radius from barycenter) + members' personal saved places are merged into a candidate list. The nearest 25 candidates are ranked by **travel time**, each member by their own mode: the shortest longest trip wins, ties go to the shortest average, and the best 8 are kept with their longest and average trip (`_shared/travel.ts`). Bike, walk and car times come from Geoapify's Route Matrix; public transport from its Routing API with `approximated_transit` (OSM transit routes, no timetables; plus 5 minutes for waiting and transfers), only for the 10 most promising venues and members' saved places. Without times (no key, API down) venues are ranked on estimates and show their distance instead. Venues come from Geoapify (a hosted OSM provider, server-side key), falling back to the public Overpass and Nominatim services, which block Supabase's servers but are kept in case Geoapify is down. If the first 8 don't satisfy the group, any "in" member can tap **"Find more places"** for another round (up to 3 rounds total)
6. **Vote** — members vote for their preferred venue; only the pinger can add a place by hand
7. **Confirm** —
   - **No vote timer set:** as soon as >50% of "in" members vote for the same venue, the meetup is confirmed.
   - **Vote timer set:** the majority short-circuit is suppressed so a couple of early voters can't lock out the rest of the group — the meetup only confirms early if *every* "in" member has voted, otherwise it waits for the timer to expire and the plurality leader (tie-broken by barycenter distance) wins. If nobody voted by then, the ping is cancelled and members are notified.

   Either way, everyone gets a push notification once a venue is confirmed. The home feed updates live (Realtime, no manual refresh needed) — a confirmed ping shows as a distinct tile with the venue, time, and a "Get Directions" button right there in the list. The ping detail screen also gets a "Done — back to home" shortcut once confirmed.
8. **Cancel or leave** — the ping creator can cancel at any time (all RSVP'd members are notified); any "in" member can leave, which removes their vote (if their departure shifts the barycenter by more than 1 km, remaining members are notified and new places are suggested)

The pinger is also notified as friends answer, and once everyone has.

---

## Places tab

A `saved_places` row is visible to its owner and to anyone who shares at least one group with them (`shares_group_with()`, an RLS helper mirroring `is_group_member()`). Each group member can independently react to any place they can see — **Loved it / It was fine / Not for me / Want to try** — via `place_ratings` (one row per `(place, user)` pair, same shape as `votes`). A place with no rating from you, or an explicit "Want to try", shows under the tab's **Want to try** filter; any of the other three ratings moves it to **Been there**. Attribution ("Added by Sarah") and a live sentiment rollup ("2 loved it, 1 wants to try") make the group's collective opinion visible at a glance.

Adding a place uses address **autocomplete via Base Adresse Nationale** (BAN — `api-adresse.data.gouv.fr`, France-only, free, no API key), which sets both the address text and coordinates in one step; the map (same Leaflet picker used elsewhere) is available afterward for fine-tuning the pin. The place detail screen shows a small read-only map preview, and the address is a tappable directions link everywhere it appears.

The **"Suggest a place"** flow during voting can pull directly from a group's shared favorites instead of manual entry, closing the loop between "places you love" and "places you meet up at."

---

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Expo SDK 56 + React Native 0.85 |
| Language | TypeScript (strict) |
| Navigation | Expo Router v3 (file-based) |
| Backend | Supabase (PostgreSQL + Realtime + Edge Functions) |
| Auth | Email/Password via Supabase (invite-only beta: `INVITE_ONLY` in `src/lib/config.ts`); Apple Sign In for later |
| Design | Apple Liquid Glass (iOS 26): native tabs and headers, `expo-glass-effect`, SF Symbols via `expo-symbols`, light and dark mode — see `docs/DESIGN.md` |
| Date picker | `@expo/ui` (native SwiftUI picker on iOS), `datetime-local` on web |
| Maps | react-native-webview (native) / iframe (web) + Leaflet.js + OpenStreetMap tiles |
| Places | OpenStreetMap data via Geoapify (server-side key), Overpass/Nominatim fallback |
| Address autocomplete | Base Adresse Nationale (BAN) — France, free, no API key |
| Location | expo-location (foreground, per-ping opt-in) |
| Push | expo-notifications + Expo Push API |
| Data fetching | TanStack React Query v5 |
| Validation | Zod v4 |
| Testing | Jest 29 + React Native Testing Library + pgTAP + Deno test |
| Build | EAS Build (cloud; iOS builds need it until full Xcode is installed locally) |

---

## Project structure

```
barry/                          ← git root and Expo project root
├── app/                        ← Expo Router file-based routes
│   ├── _layout.tsx             ← Root: auth gate, sheets, notification handler
│   ├── (auth)/                 ← Sign-in, forgot / reset password
│   ├── (app)/                  ← Authenticated app (native tabs)
│   │   ├── (feed)/             ← Pings tab: feed + ping detail
│   │   ├── (places)/           ← Places tab: group-shared favorites + ratings
│   │   └── (profile)/          ← Me tab: profile, groups (group/[id], members), settings
│   ├── create-group.tsx        ← Sheet
│   ├── create-ping.tsx         ← Sheet (group, message, optional time, vote timer)
│   ├── ping-time/[pingId].tsx  ← Sheet: the pinger sets the time, others suggest one
│   ├── add-saved-place.tsx     ← Add/edit a place (BAN autocomplete + map)
│   ├── rsvp/[pingId].tsx       ← RSVP sheet (in/out/maybe + location)
│   ├── suggest-place/[pingId]  ← Suggest a venue (the pinger: favorites picker + manual)
│   ├── invite/[groupId].tsx    ← Invite friends
│   ├── feedback.tsx            ← Beta feedback
│   ├── change-password.tsx
│   └── join/[code].tsx         ← Invite deep-link landing
├── src/
│   ├── hooks/                  ← React Query hooks (one file per domain)
│   ├── components/             ← Card, Button, Icon, GlassSurface, TimePicker, PingWhen…
│   ├── lib/                    ← Supabase client, theme (light/dark/high contrast), accessibility settings, header options
│   ├── schemas/                ← Zod schemas + inferred TypeScript types
│   ├── types/                  ← database.types.ts (Supabase generated)
│   └── utils/                  ← Pure utilities (barycenter, answers, meetupTime, searchAddress…)
├── assets/icon-source/         ← App icon SVGs (see its README)
├── docs/DESIGN.md              ← Liquid Glass design charter
├── supabase/
│   ├── migrations/             ← SQL migrations (schema, RLS, triggers)
│   ├── functions/              ← Deno Edge Functions (database triggers + one cron-scheduled)
│   │   ├── _shared/            ← Service client, service-key guard, OSM venues, vote-decision logic
│   │   ├── send-push-notification/
│   │   ├── notify-group-on-ping/
│   │   ├── notify-voting-started/
│   │   ├── notify-ping-cancelled/
│   │   ├── notify-rsvp-change/
│   │   ├── notify-pinger/      ← tells the pinger who answered
│   │   ├── notify-time/        ← time suggestions and time changes
│   │   ├── fetch-nearby-places/
│   │   ├── check-vote-majority/
│   │   └── finalize-ping-vote/  ← cron-scheduled: confirms pings whose vote timer expired
│   └── tests/
│       └── rls.sql             ← pgTAP RLS tests
├── app.json
├── eas.json
└── tsconfig.json
```

---

## Prerequisites

- Node.js 24 LTS
- [EAS CLI](https://docs.expo.dev/eas/): `npm install -g eas-cli`
- [Supabase CLI](https://supabase.com/docs/guides/cli): `npm install -g supabase`
- A Supabase project (free tier works)
- **For local Android builds:** JDK 17, Android SDK, and an Android emulator (Pixel 9 AVD recommended)

---

## Setup

### 1. Install dependencies

```bash
npm install --legacy-peer-deps
```

> `--legacy-peer-deps` is required because expo-router pulls in react-dom@19 which conflicts with the react@19 peer resolution. This is a known Expo SDK 56 issue.

### 2. Environment variables

Copy the example and fill in your values:

```bash
cp .env.example .env.local
```

```env
EXPO_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
```

The anon key is safe to put in the client — all data access is gated by Row Level Security. **Never put the service role key in `.env.local` or anywhere in the client.**

### 3. Supabase — link and migrate

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

### 4. Regenerate database types

After any migration:

```bash
npx supabase gen types typescript --linked > src/types/database.types.ts
```

### 5. EAS — link project

```bash
eas build:configure
```

This writes the EAS project ID into `app.json` under `extra.eas.projectId`. Push notifications **will not work** without this step.

### 6. Supabase — function triggers

No dashboard webhooks: the migrations create database triggers (`call_edge_function()`, migration 022, then 025 and 028) that call the Edge Functions through `pg_net` with the Vault secrets from step 7. Without those secrets (local and test databases) the triggers do nothing. Every function checks that the caller holds a service-level key (`_shared/auth.ts`).

| Function | Fires on |
|---|---|
| `notify-group-on-ping` | `pings` INSERT |
| `notify-voting-started`, `fetch-nearby-places` | `pings` status → voting |
| `notify-ping-cancelled` | `pings` status → cancelled |
| `check-vote-majority` | `votes` INSERT / UPDATE |
| `notify-rsvp-change`, `notify-pinger` | `rsvps` INSERT / status UPDATE |
| `notify-time` | `time_suggestions` INSERT / UPDATE, `pings.proposed_time` UPDATE |

Deploy a function with `npx supabase functions deploy <name>`.

### 7. Supabase — vote timer cron job

The optional per-ping vote timer relies on `finalize-ping-vote`, which is invoked on a schedule (every minute) rather than by a database trigger — the only cron-triggered Edge Function in the project. It and the function triggers (step 6) need setup migrations can't do on their own:

1. **Enable `pg_cron` and `pg_net`**: Dashboard → Database → Extensions → enable both.
2. **Store secrets in Vault** (SQL Editor, run once):
   ```sql
   SELECT vault.create_secret('https://<your-project-ref>.supabase.co', 'project_url');
   SELECT vault.create_secret('<your-service-role-key>', 'service_role_key');
   ```
3. **Register the cron jobs.** If `pg_cron`/`pg_net` weren't enabled yet when migrations `003` and `011` ran, their `cron.schedule(...)` calls were silently skipped (gated behind `IF EXISTS (... pg_extension ...)`). Re-run them once via the SQL Editor — see `supabase/migrations/003_triggers.sql` and `supabase/migrations/011_finalize_vote_cron.sql` for the exact statements.
4. **Verify**: `SELECT jobname, schedule FROM cron.job;` should list `barry-expire-pings`, `barry-nullify-locations`, and `barry-finalize-ping-vote`.

---

## Development

### Web preview

Useful for quickly iterating without a native build. Maps and location
sharing work on web too (Leaflet in an iframe, browser geolocation) — the
one thing that doesn't work is push notifications. "Get Directions" opens
openstreetmap.org on web instead of a native maps app, since the
`geo:`/`maps:` URI schemes used on Android/iOS have no browser handler.

```bash
npm start
# opens a web tab automatically, or press "w" in the terminal
```

For a static export instead:
```bash
npx expo export --platform web
npx serve dist
# Open http://localhost:3000
```

### Local Android (recommended for day-to-day dev)

Requires JDK 17 and an Android emulator. Builds locally — no EAS account needed.

```bash
# First run: compiles all native modules (~25 min). Subsequent runs use Gradle cache (~2 min).
npx expo run:android
```

### EAS cloud build (no local Android SDK required)

```bash
eas build --platform android --profile development
```

> **Expo Go will not work.** `react-native-webview`, `expo-notifications`, and OAuth deep links all require a custom native build.

### Authentication in development

The private beta is **invite-only** (`INVITE_ONLY = true` in `src/lib/config.ts`): the sign-in screen shows email and password only, sign-ups are disabled in Supabase, and no email is ever sent. Accounts are made in the SQL editor:

```sql
select * from admin.create_user('friend@example.com', 'Friend');   -- returns a generated password
select * from admin.set_password('friend@example.com');            -- forgotten password
```

The `handle_new_user` trigger creates the matching `profiles` row. For a public launch: flip the flag, re-enable sign-ups and add SMTP.

---

## Building

### Android dev build (sideload APK — no local Android SDK needed)

```bash
eas build --platform android --profile development
```

### iOS (requires Apple Developer account + registered UDID)

```bash
eas build --platform ios --profile development
```

Register your device UDID in the Apple Developer portal first.

### Production

```bash
eas build --platform all --profile production
eas submit --platform all
```

---

## Testing

### Unit tests (Jest)

```bash
npm test
npm run test:watch
```

Tests live in `src/**/__tests__/` and `tests/`. Uses Jest 29 — do **not** upgrade to Jest 30, it is incompatible with jest-expo 56.

### Edge Function tests (Deno)

```bash
deno test supabase/functions/check-vote-majority/check-vote-majority.test.ts
deno test supabase/functions/finalize-ping-vote/finalize-ping-vote.test.ts
deno test supabase/functions/fetch-nearby-places/fetch-nearby-places.test.ts
deno test supabase/functions/notify-ping-cancelled/notify-ping-cancelled.test.ts
deno test supabase/functions/notify-rsvp-change/notify-rsvp-change.test.ts
deno test supabase/functions/notify-pinger/notify-pinger.test.ts
deno test supabase/functions/notify-time/notify-time.test.ts
deno test supabase/functions/_shared/
```

### Database / RLS tests (pgTAP)

Requires a local Supabase stack (on macOS, Docker comes from Colima: `colima start`):

```bash
npx supabase start
npx supabase test db
```

Covers RLS policies plus the `start_ping_voting` RPC (timer deadline stamping, idempotency once voting has started, and that only the creator/an admin can start voting on a ping), the Places sharing model (`saved_places`/`place_ratings` visibility across shared groups, owner-only writes, rating authorization, cascade delete on place removal), account deletion and data export, admin accounts, invite codes, and time suggestions (members only, active pings, the next 60 days, not the pinger).

---

## Security

- **No service role key on the client** — ever. It lives only in Edge Function environment variables.
- **RLS on every table** — no exceptions. The `is_group_member(gid)` SECURITY DEFINER helper keeps policy definitions concise.
- **OpenStreetMap only for places** — venue data comes from OSM via Geoapify; its key lives only in Edge Function secrets.
- **Time suggestions** are personal data like RSVPs: included in "Export my data", deleted with the account.
- **Location data** is optional per ping. A pg_cron job nullifies `rsvps.latitude` / `rsvps.longitude` when a ping reaches a terminal state (confirmed or cancelled).
- **PKCE flow** is used for all OAuth — authorization codes cannot be intercepted without the code verifier.
- **Push tokens** are deleted from `push_tokens` on sign-out and re-registered fresh on next sign-in.

---

## Deep links

The app handles the `barry://` URL scheme:

| URL | Destination |
|---|---|
| `barry://join/<code>` | Group invite landing screen |
| `barry://auth/callback` | OAuth redirect (handled internally) |

Push notification taps deep-link to `/(app)/(feed)/ping/<pingId>`.
