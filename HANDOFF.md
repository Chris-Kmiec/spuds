# Spuds — handoff / current state

Living document. **Update it when you finish something**, so any future session
can pick up cold. Last updated: 2026-12-20.

- **Live:** https://getspuds.com (also www → apex redirect)
- **Repo:** https://github.com/Chris-Kmiec/spuds (`main`)
- **Deploy:** automatic — every push to `main` deploys to production via
  Vercel's GitHub integration (confirmed 2026-10-06). No CLI login needed.
- **Previews:** every pushed branch also gets a Vercel preview deploy. The
  exact URL is on the commit's GitHub deployment status
  (`gh api repos/Chris-Kmiec/spuds/deployments?ref=<branch>`). Previews can't
  load the map (Mapbox token is restricted to getspuds.com), and Discord login
  redirects to production unless the preview URL is allow-listed in Supabase.

---

## What's built and verified in production

| Area | Status |
| --- | --- |
| Auth | Email/password **+ Discord OAuth**. Email confirmation is OFF (instant signup). |
| Onboarding | 5-step gaming identity → games, platforms, play style, availability, location |
| Discover | Map-first (redesigned 2026-12-17, modelled on Zillow's app): full-screen map, one search row on phones (search box with a Filters button inside, badged with how many are on, opening When/Type chips; bell beside it), and the list in a bottom sheet that snaps peek / half / full (drag or tap the handle). The list follows the map — "N parties in this area" — with a "For you" rail (featured + your games) on top. Tapping a pin drops the sheet and shows that party's card. From 768px up there's no sheet: a list panel (42% wide, two-up card grid when it fits) sits left of the map, and hovering a card or pin highlights the other; search moves into the top bar (When ▾ and Type ▾ dropdowns from 1024px, the Filters button on tablets). `discover-explorer.tsx`, `components/discover-search.tsx`; snap/viewport maths in `lib/discover-sheet.ts` |
| Map pins | Mapbox, type-specific pins (gamepad / dice / TV / trophy). On previews the map stays blank (token is restricted to getspuds.com) and the list shows every party |
| Live map | Discover keeps parties until they end (no end time: 4 h), so live ones stay. Pins carry a going-count bubble ("Full" at capacity) and a label only when live, today or tomorrow ("Live", "8 PM", "Tomorrow"). Up to 3 live/starting-within-2h parties pulse (static ring with reduced motion). Pins closer than 60px fold into numbered groups that zoom in on tap; the selected pin never groups. The map opens on the viewer's neighbourhood (them + parties within 3 mi, else the nearest) with a "you" dot; first visit per session, pins drop in and the camera glides. Chip: "N parties near you tonight · N live" or "Next party near you: …". An empty map area shows a "Be the first to host one" card with Host a party / Show all parties. The basemap is recoloured at runtime to Spuds cream (light) and soil (dark), with business labels hidden (`MAP_COLOURS`/`warmUp` in `parties-map.tsx`; colours only show on getspuds.com because the Mapbox token is referrer-locked). Logic in `lib/map-pins.ts` (unit tested); spec and later ideas in `docs/design/live-map.md` |
| Parties | Detail page, RSVP with guests + message, capacity-aware waitlist |
| Sharing | **Party pages are public** (no account needed), rich Discord/iMessage previews (`lib/party-preview.tsx`), Share button; sign-up/Discord/onboarding all return to the party with the RSVP sheet open. Publishing lands hosts on `/events/:id/share` (preview card + ready-to-paste invite); "Invite people" brings them back. Guests who RSVP "going" land straight on `/events/:id/share?rsvp=1` ("You're in!", invite in a guest's voice: "I'm going to … come with me!"), and the going bar keeps an "Invite friends" button; "Can't make it?" (with a confirm) sits at the bottom of the party page, under the party chat. Every share link carries the sharer's username (`?from=`, `partyInvitePath`): the party page shows "Dana invited you" to anyone not already going, the link preview title becomes "Dana invited you to …", and the inviter survives sign-up and onboarding. Nothing is stored yet |
| Waitlist | **Auto-promotion** when a spot frees up, and when a host raises capacity |
| Hosting | Create wizard, **edit party**, host dashboard w/ attendees + stats, cancel |
| Host analytics | Unique views per party (`party_views`, migration 00016), RSVP rate, repeat-guest rate, shown overall and per party on `/profile/hosting` (the host dashboard, linked from Profile; `/create/manage` redirects there). Views tracked from 2026-12-08 on; the host's own visits and headless browsers (incl. e2e) aren't counted |
| Attendance check-in | Hosts tick off who came on `/profile/hosting` (the host dashboard, linked from Profile; `/create/manage` redirects there), from 1h before start until 7 days after the end (party page shows the host a "Check in" shortcut then). Feeds an Attendance stat on the host dashboard (only parties where the host checked anyone in) and a "Showed up to N parties" badge on profiles. Guests can't check themselves in: `checked_in_at` is only writable through `set_attendance()` (migration 00017, enforced by trigger) |
| After-party connect | `/events/:id/crew` ("Who did you play with?"): the host + checked-in guests (or all confirmed guests if nobody was checked in), each with Follow / Message, plus "Follow everyone" and a review nudge. Linked from the party page once it starts. An hourly `pg_cron` job (`after-party-nudges`, migration 00019) sends an in-app notification at 10:00 party-local time the day after, once per person per party, only if the crew has 2+ people. Crew rule lives in both `src/lib/crew.ts` and the SQL — keep in sync |
| Repeating parties | Hosts pick Just once / Every week / Every 2 weeks / Every month when creating a party, or later on the host dashboard. Monthly means the same weekday of the month ("2nd Thursday"; a 5th week counts as the 4th). Hourly job `create-next-parties` (:40, migration 00020) copies the latest party in an active series once it ends (details, private address, clan), shifted in the party's own timezone, and sends a `party_repeat` in-app notification to its confirmed guests. One upcoming party per series. Cards get a "Weekly" badge; the party page says "Every Thursday". `lib/repeat.ts` |
| Photos | Uploads for party covers, avatars, clan banners (Supabase Storage) |
| Social | Clans (renamed from Communities 2026-12-17; routes `/clans`, old `/communities` links redirect; database tables keep the `communities` names), profiles, follows, reviews w/ tags, badges. A party hosted for a clan shows the clan on its card ("· clan party") and a link card on the party page |
| Messaging | Realtime party chat + DMs |
| Navigation | Phones: bottom tab bar. From 768px up: a full-width top bar (wordmark, Discover search on /discover, tabs, notification bell) instead; tab labels show from 1280px, icons only below. Pages make room via CSS vars `--nav-h` / `--top-nav-h` (`.pb-nav`, `.pt-top-nav`, `.above-nav`), which switch at that breakpoint. `components/app-nav.tsx` |
| Mobile / app feel | `viewport-fit=cover` so safe-area insets work, no double-tap zoom (`touch-action: manipulation`; pinch still works), web app manifest + icons in `public/icons` so Add to Home Screen opens full-screen |
| Notifications | In-app inbox + live unread bell, **and real email** (Resend) |
| Report and block | Report a party ("Report this party" at the bottom of the party page) or a person (profile "More" menu): reason + optional details, optional "Also block them". Reports go to `public.reports` (write-only for users, 10 a day each) and email `REPORTS_EMAIL` if set on Vercel; review them in the Supabase table editor and set `status`. Blocks (`public.blocks`, migration 00024) work both ways: the database refuses RSVPs to each other's parties, DMs and follows; blocking drops follows and takes the blocked person off the blocker's upcoming guest lists; the app hides each other's parties (Discover, clans), DMs and party-chat messages via `blocked_user_ids()`. Unblock from the same menu. `components/safety.tsx`, `lib/safety-actions.ts` |

## Product decisions (don't undo these without asking)

1. **"Parties," never "events"** in user-facing copy. Code/routes/DB still use
   `event` — deliberate, so URLs and tables stayed stable.
2. **Party types:** Video games · Tabletop games · TV and movies · Sports
   (`sports_party`, game-day watch parties; added 2026-12). Tournament,
   LAN, Club meetup and "casual" were all removed. Clans cover the
   recurring-group use case that Club meetup duplicated.
3. **Casual-first:** skill level was removed from hosting, discovery, and
   party pages entirely.
4. **Price only on the party detail page** — not on cards, not a filter, so
   browsing doesn't lead with cost.
5. **Design system is enforced** — see `DESIGN.md`. `npm run lint:design`
   fails on emoji in UI chrome.
6. **Growth runs on shared party links** (Discord, group chats). A logged-out
   visitor sees the whole party — host, reviews, who's going — except the
   street address (city only) and attendee names (faces only). Previews use
   the same rules.
8. **Street addresses are private to the host and confirmed guests**, for
   every party, venue or home (decided 2026-12-17). Everyone else, signed in
   or not, sees the venue name, the city, and a map pin 150–400 m off. This is
   enforced in the database, not just the UI (migration 00018).
7. **Email stays high-signal**: only waitlist promotion, new RSVP to your
   party, new review, and a day-before reminder. Chat messages and follows are
   deliberately in-app only.

## Architecture notes worth knowing

- **DB triggers own the workflows**: signup creates a profile (OAuth-aware,
  collision-safe usernames), publishing a party opens its chat, RSVP joins you
  to it, cancelling frees a waitlist spot, and notifications are created in SQL.
- **Email dispatch avoids a service-role key in the app**: a Postgres trigger
  uses `pg_net` to POST an assembled payload to `/api/email/notify`, which is
  guarded by a shared secret stored in `private.email_config`.
  (pg_net's functions live in the `net` schema, *not* `extensions.net`.)
- **Party locations are split**: `events` holds only public `area`
  ("City, ST") and an approximate lat/lng; the street address and exact pin
  live in `event_locations` (RLS: host + `going` guests). The app still
  writes `address`/`latitude`/`longitude` to `events` and a trigger moves
  them across (`''` clears the address). Read them with `getPartyLocation()`.
- **Private profile fields** (2026-12-19): home coordinates, `email_opt_in`
  and `unsubscribe_token` live in `profile_private` (RLS: only the user).
  `profiles` stays public for names/avatars. `getCurrentProfile()` merges
  your own coordinates in (`MyProfile`); email functions read the private
  table. Unsubscribe tokens were re-issued on the move (the old ones had
  been public). Migration 00021 is applied; **00022 (drops the old columns
  from `profiles`) runs only after the 00021 app code is live.**
- **Reminders** run on a daily Vercel cron and are idempotent per attendee.

## Tests

```bash
npm test          # vitest unit tests (timezone math, pricing, badges, distance)
npm run test:db   # vitest against a local Supabase (see below); writes data, never production
npm run test:e2e  # playwright, read-only, runs against production by default
```

E2E is deliberately **read-only** so it's safe against production. Override the
target with `E2E_BASE_URL` (e.g. a preview deploy or `http://localhost:3000`).

GitHub Actions (`.github/workflows/ci.yml`) runs on every push to any branch:

- **Lint, test, build**: design lint, unit tests, production build.
- **Test database**: starts a throwaway Supabase in Docker, applies every
  migration from zero and then `supabase/seed.sql`, runs `npm run test:db`,
  then builds the app against that database and checks it serves a seeded
  party page with the street address hidden. It fails if a migration no
  longer applies from scratch or the seed no longer fits the schema.
- **E2E against production**: only after a push to `main`.

### The test database (added 2026-12-20)

```bash
npm run db:start   # local Supabase: all migrations + seed, then writes .env.test.local
npm run test:db    # database tests
npm run db:env     # prints the two lines to put in .env.local to run the app on it
npm run db:reset   # wipe and rebuild from migrations + seed
npm run db:stop
```

- Needs Docker and the Supabase CLI **2.x** (CI pins 2.122.1; CLI 3.x rejects
  the `[inbucket]` section of `supabase/config.toml`).
- `scripts/test-db-env.mjs` reads the local URL and keys from
  `supabase status` and writes `.env.test.local` (git-ignored). The
  service-role key is exposed to tests only, as
  `TEST_SUPABASE_SERVICE_ROLE_KEY`, so the app under test never has it.
- **Fixtures** live in `tests/support/supabase.ts`: `createTestUser()`,
  `createTestParty()`, `rsvp()`, `anonClient()`, `adminClient()`. Every test
  makes its own users and parties, so tests don't depend on each other or on
  order. Use the admin (service-role) client for setup only; assert through
  the anon client or a user's own signed-in client, so row-level security is
  what's being tested. The helpers refuse to run against anything but
  `127.0.0.1`/`localhost`.
- The demo seed is loaded too (8 demo users, 11 parties). Treat it as
  read-only scenery in tests.
- `tests/db/smoke.test.ts` is the starting point for the database security
  suite.

### Repo vs. live database (checked 2026-12-20)

A database built from the repo was compared with production (tables,
columns, constraints, indexes, policies, triggers, grants, functions, cron
jobs, storage buckets, realtime). They match, with two notes:

- `host_party_views` was callable by logged-out users on a from-scratch
  build. Production had been fixed by hand ("00016b" in its migration
  history, never committed). **Migration 00028** puts that fix in the repo
  (00027 is the Detroit demo move, on its own branch).
  It is a no-op on production and has **not** been applied there yet.
- Four functions on production have their inline comments stripped
  (`create_next_parties`, `enforce_join_mode`, `notify_on_rsvp`,
  `record_party_view`); the code is identical.

The demo data has drifted from the seed (for example the Mario Kart party is
in Ferndale, MI on production). That's expected: the seed is for local and
CI use.

## Open items / next steps

**Needs the user (dashboard access):**
- [ ] Add `REPORTS_EMAIL` to Vercel (where report alerts go). Without it
      reports are still saved, just not emailed.
- [ ] Add `SUPABASE_SERVICE_ROLE_KEY` to Vercel — only the day-before reminder
      cron needs it; everything else already works.

**Design system (Phase 1 and 2 of the design audit, shipped):** deeper
accessible pink/green, avatar initials fallback, labelled form fields, human
status words, Plus Jakarta Sans headings, dark mode via swapped role colours
in `globals.css` (see DESIGN.md), party page as sections with a sticky desktop
booking box, dashboard as rows with a per-party page at
`/profile/hosting/[id]`, and skeleton `loading.tsx` routes.
Phase 3 (brand): Spud the mascot and the logo (`components/brand.tsx`), new
app icons in `public/icons/`, generated party covers instead of stock photos
(`components/party-cover.tsx`, `lib/cover.ts`; the host form's
`cover-picker.tsx`), a landing page led by real upcoming parties, and a
confetti "You're in!" moment after RSVP.

**Database functions are locked down (2026-12-19, migration 00023).**
Supabase grants EXECUTE on every new public function to `anon` and
`authenticated`, so each one is callable from the public API. Until 00023,
anyone could call `create_notification` and make Spuds email any user a
link of their choosing. Rule now: a function is callable from the API only
if the app calls it with `supabase.rpc()` **and** it checks the caller
itself. **When you add a function, revoke EXECUTE from public/anon (and
authenticated unless the app calls it).** Deliberately public:
`record_party_view`, `unsubscribe_by_token`, `is_conversation_participant`
(used in RLS). Signed-in only: `host_party_views`, `set_attendance`,
`set_party_repeat`. Still open on Supabase's scan: `host_stats` is a
security-definer view (public ratings, intended), and leaked-password
protection is off (dashboard toggle: Auth settings).

**Migrations are applied by hand** (Supabase's migration history is
empty). 00015 and 00016 were found missing in production on 2026-12-19 and
applied then. Before relying on a migration, check the live schema.

**Operational gotchas learned the hard way:**
- **`next build` depends on Google Fonts being reachable.** On 2026-12-20 a
  CI build failed inside `next/font` ("Cannot read properties of null") and
  passed on a re-run with no changes. The Test database job retries its
  build once. The same blip could fail a Vercel deploy (redeploy fixes it);
  self-hosting the two fonts with `next/font/local` would remove the risk.
- **Don't use the Claude desktop app's built-in browser pane on this PC** —
  it coincided with a bluescreen. Verify UI with headless Playwright instead.
- Route groups: `/events/[id]` lives in `(public)`, `/events/[id]/edit` in
  `(app)`. Middleware allow-lists only the party page and its preview image.
- **Supabase free tier pauses after ~1 week idle**, which takes the whole app
  down (DNS for the project stops resolving). Restoring from the dashboard
  brings data back intact. Pro (~$25/mo) is the real fix before launch.
- **The Mapbox token is Referer-restricted to getspuds.com**, so it only works
  from the browser. Server-side geocoding returns 403 — that's why geocoding
  happens client-side and coordinates are passed into the server action.
- **Demo parties self-refresh nightly** via a `pg_cron` job
  (`refresh-demo-parties`, 08:00 UTC) so the feed never ages into the past.
  It only touches the fixed seed UUIDs, never real parties.

- **"Your people are going" alerts:** when someone RSVPs, their followers get a `friend_going` notification ("Dana is going to Smash night"), from `private.notify_followers_going()` (migration 00025). One per person per party; upcoming published parties only; never the host, people already going or waitlisted, or across a block. Email at most once per 20 hours per person.
- **Analytics:** Vercel Web Analytics (`components/analytics.tsx` in the root layout) records page views and referrers, without cookies. Query strings are stripped before sending. It only collects once Analytics is enabled for the project in the Vercel dashboard. Custom events (`track()`) need Vercel Pro.

**Request to join (host approval, migration 00026):** hosts pick "Who can join?" (Anyone / Request to join) when creating or editing a party (`events.join_mode`: open | approval). On approval parties a guest's RSVP becomes `status = 'requested'` (the `enforce_join_mode` trigger forces this, so the API can't skip it). The host approves or declines on `/profile/hosting/[id]` via `respond_to_request()`: approve gives going, or waitlist when full; decline gives `declined`, which the guest can't undo. Requested/declined rows are visible only to that guest and the host. New notifications `join_request` (to host) and `request_approved` (to guest) are in-app and emailed. The address and party chat still unlock only at going. Repeating parties copy the setting. Invite-only parties are the planned next step.

**Candidate next features (no keys needed):**
- [x] **Make the map feel alive**: first bundle, first-to-host card and warm map colours shipped 2026-12-20 (see Live map above). Still open from the brainstorm: when parties are
      near you, the map should feel like something's happening. Ideas:
      pins that pulse for parties starting soon or happening now, "Tonight"
      and "Live now" pin states, going-count or friend-avatar bubbles on
      pins, a "3 parties near you tonight" chip, heat/glow around busy
      areas, fly-to the nearest party on first load.
- [ ] Add to calendar; "your people are going" alerts; clan tags

**Candidate next features (need a key/account):**
- [ ] Stripe payments for paid parties
- [ ] AI-powered recommendations

## Local dev

```powershell
powershell -File start-spuds.ps1
```

Starts the WSL keep-alive, local Supabase, and the dev server. Required after
every reboot — see README for the environment quirks on this machine.
