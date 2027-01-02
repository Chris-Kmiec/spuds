# Spuds — handoff / current state

Living document. **Update it when you finish something**, so any future session
can pick up cold. Last updated: 2027-01-02.

`CLAUDE.md` at the repo root loads the standing rules into every session.
**Read these too:** `docs/PRODUCT.md` (product principles),
`docs/SECURITY.md` (what must stay private and from whom), `DESIGN.md`
(visual rules). Before calling a change done, run the `verify` skill
(`.claude/skills/verify/SKILL.md`).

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
   or not, sees the venue name, the city, and a map pin 150–500 m off (the same pin for
   every party at that address, migration 00047). This is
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
npm run test:e2e:local  # playwright, the tests that DO things, against the local Supabase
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
- **E2E on the test database**: the write-path suite (below), phone and
  desktop.
- **E2E against production**: only after a push to `main`.

### The test database (added 2026-12-20)

```bash
npm run db:start   # local Supabase: all migrations + seed, then writes .env.test.local
npm run test:db    # database tests
npm run db:env     # prints the two lines to put in .env.local to run the app on it
npm run db:reset   # wipe and rebuild from migrations + seed
npm run db:stop
```

- On Linux, ports 44320-44324 can be grabbed by an outgoing connection
  before Supabase starts ("address already in use"). CI reserves them with
  `sysctl net.ipv4.ip_local_reserved_ports`; locally just start again.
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
- `tests/db/smoke.test.ts` checks the stack itself; the security suite is
  described below.

### Write-path E2E (added 2026-12-20)

`e2e-local/` with `playwright.local.config.ts`: about 45 tests, each run on a
phone (Pixel 7) and a desktop viewport, against the built app on the local
Supabase. They sign up, host, RSVP, block and so on, so they must never
point at production; the fixtures refuse anything but localhost.

```bash
npm run db:start          # once
npm run build:test        # builds the app with the local URL and anon key
npm run test:e2e:local    # starts the app on :3100 and runs everything
npm run test:e2e:local -- rsvp --project mobile   # one file, one viewport
```

| File | Journeys |
| --- | --- |
| `signup.spec.ts` | sign up, onboarding, landing on Discover; a shared link surviving sign-up; login errors; private pages bouncing to login and back |
| `hosting.spec.ts` | the wizard for each of the four party types; edit; cancel; only the host can edit |
| `rsvp.spec.ts` | RSVP with guests and a message; full party, waitlist, promotion on cancel and on raised capacity; friend-going alerts |
| `request-to-join.spec.ts` | request, approve (going, or waitlist when full), decline (no re-request), withdraw; address and chat only once approved; nobody approves themselves |
| `safety.spec.ts` | block (RSVP, follow, DM, Discover, both ways) and unblock; report a party and a person |
| `social.spec.ts` | live party chat, DMs, follow/unfollow, the live bell |
| `party-times.spec.ts` | a party past midnight, one with no end time, one with a broken timezone |
| `privacy.spec.ts` | rounded location, guests' names signed out, blocked people, a block that fails |
| `after-party.spec.ts` | check-in and undo, who can check in and when, reviews, the "who did you play with" page |
| `repeating.spec.ts` | setting and stopping repeats; `create_next_parties()` making the next party once, copying the address and join setting, telling past guests |
| `discover.spec.ts` | finding a new party; drafts and cancelled parties hidden |

Writing more:

- Start from `e2e-local/support/app.ts`. `as(user)` gives a browser window
  already signed in as that user; `visitor()` a logged-out one. Make people
  and parties with `createTestUser()` / `createTestParty()`, so every test
  owns its data and can run in any order, in parallel.
- Set up state through the database helpers, act through the UI, and check
  both the screen and the database.
- The party page prints its key facts twice (phone and desktop layouts, one
  hidden by CSS). Use `shown(page, text)` for those.
- No retries are configured on purpose. If a test is flaky, find out why:
  the first flaky test in this suite turned out to be a real bug (below).
- On a machine whose Chromium isn't the one Playwright downloads, set
  `E2E_CHROMIUM_PATH`.

### Bugs the new tests found (fixed on `claude/launch-readiness`)

- **Page updates that never appeared** (the big one). After an RSVP onto
  the waitlist, a request to join, a withdrawal, an approval, or any other
  change that updates the page in place, the screen sometimes kept showing
  the old state until reloaded. Measured on a party page: about half the
  time locally, and 11 stuck out of 32 on getspuds.com with a read-only
  probe. Cause: the React build inside Next 15.5 (still there in 15.5.31)
  can lose part of an update that arrives in several network pieces.
  Fix: `src/components/whole-updates.tsx` reads Next's own update responses
  to the end before the router gets them. After shipping, the same probe
  on getspuds.com completed 16 of 16. The file explains how to retire
  it after a Next upgrade. Guarded by "the page keeps up with every change"
  in `request-to-join.spec.ts`, which fails 9 times in 10 without the fix.
- **Review counts multiplied by parties hosted.** `host_stats` counted each
  review once per party, so a host with 3 reviews and 4 parties showed
  "12 reviews" (confirmed on production). **Migration 00030** counts each
  review once (applied 2026-12-21; that host now shows 3).
- **The review thank-you flashed and vanished.** Submitting a review
  refreshed the page, which removed the form that was showing "Thanks".
  The review section now stays mounted (`review-form.tsx`, `reviewed` prop).
- **A wrong password wiped the email field**, and a sign-up error wiped the
  whole form. Both now keep what was typed (never the password).

### Database security suite (added 2026-12-21)

`tests/db/` (run with `npm run test:db`, and in CI's "Test database" job):
about 110 checks of who can see and do what, made through the same public
API the browser uses, as each kind of person. `tests/support/world.ts`
builds the cast: a host, guests who are going / waitlisted / requested /
declined, a blocked user, a signed-in stranger, and a logged-out visitor.

| File | What it pins down |
| --- | --- |
| `catalog.test.ts` | Read from Postgres itself: every table has row-level security; only the listed functions are callable from the API; nothing in `private` is reachable; elevated functions pin `search_path`. **A new function or table that breaks the rule fails here.** |
| `visibility.test.ts` | Exact addresses (host and going guests only), requested/declined RSVPs (that guest and the host), party chat, `profile_private` (owner only), reports (nobody), notifications, blocks, drafts and cancelled parties |
| `rsvp-rules.test.ts` | Capacity, the waitlist, which parties can be joined, Request to join, blocks: all enforced even when the app is skipped |
| `chat.test.ts` | Who can get into a party chat or a DM |
| `reviews.test.ts` | Only guests who went, only after the party, only of its host |
| `party-times.test.ts` | Made-up timezones are refused; a party with no end time counts as on for four hours |
| `ownership.test.ts` | Every table people write to: your own rows only; featured parties, clan roles and clan parties |
| `functions.test.ts` | Each callable function called by people who shouldn't get anything from it |
| `notes-and-limits.test.ts` | RSVP notes are private; size and format limits |
| `storage.test.ts` | Uploads: own folder only, images only, 5 MB |

When you add a table, a column people shouldn't all see, or a function:
add the case here first, watch it fail, then write the migration.

### Holes the suite found (closed by migrations 00031–00036)

All were cases where the app applied a rule in its own code and the
database didn't, so a direct API call skipped it. Production data was
checked on 2026-12-21 (read-only): **no sign any of them was ever used.**

| Migration | What was possible before |
| --- | --- |
| `00031_rsvp_rules` | Take a spot at a full party or jump off the waitlist; RSVP to a cancelled, draft or finished party; **move an RSVP to another party, skipping host approval and blocks and unlocking its address and chat**; back-date yourself to the front of the waitlist; claim hundreds of extra guests |
| `00032_chat_membership` | **Add yourself to any party chat or DM given its id** (a guest removed from a party already knows it); add anyone else to a chat you're in; keep the chat after stepping down to the waitlist |
| `00033_reviews_need_attendance` | Review any host for any party without having gone, or before it happened |
| `00034_party_and_clan_integrity` | Feature your own party on Discover; attach a party to a clan you're not in; join a clan as "owner"; call six internal helper functions |
| `00035_private_rsvp_notes` | **Read every guest's note to the host, logged out.** Notes now live in `rsvp_notes` (guest and host only); a trigger moves them off the public row, like street addresses |
| `00036_input_limits` | Store a 50,000-character title or a username with spaces |

All applied to production on 2026-12-21, after the code shipped. (00035
had to follow the code: once it is applied, hosts only see guests' notes
through the new host-dashboard code, which reads `rsvp_notes`.) The 17 notes that existed were moved across.

How RSVP writes are checked now (all BEFORE triggers on `event_attendees`,
run in name order): `enforce_block_rsvp` → `enforce_join_mode` →
`enforce_rsvp_rules` → `protect_checked_in_at` → `split_rsvp_note`. The
first three only judge a guest's own writes; the host approving, the
waitlist moving up, blocks and scheduled jobs pass through. The app saves
RSVPs as an upsert, which runs the INSERT triggers and then the UPDATE
triggers on the same row: see the comment in 00031 before changing any
of them.

Left as they are, on purpose or for a decision:

- When A blocks B, B is taken off A's guest lists, but A stays on B's.
- Anyone can inflate a party's view count by calling `record_party_view`
  with made-up visitor ids. It only affects the host's own analytics.
- Guests' "+1/+2/+3" still don't count toward capacity.

Things noticed along the way, for the audit pass:

- ~~When a host cancels, guests aren't told, and the party page becomes a
  bare 404.~~ Fixed in the launch audit: an in-app notice (migration 00038)
  and a "This party isn't available" page.
- ~~A taken username is silently swapped for a free one at sign-up (by
  design in migration 00010, but the person is never told).~~ Since
  2026-12-25 the email sign-up form says "That username is taken. Try
  another one." before anything is created. The database still hands out a
  free name for Discord sign-ups and for two people racing for the same
  name (`tests/db/usernames.test.ts`).
- ~~The review stars and the selectable chips have no accessible names or
  pressed state.~~ Fixed in the launch audit. ~~Still open: on the host dashboard, a tap on a repeat option while the
  previous one is still saving is ignored.~~ Fixed 2026-12-25: the control
  remembers the latest tap and saves it once the current save finishes
  (`repeat-control.tsx`).
- ~~`create_next_parties()` fails with a foreign-key error if two runs
  overlap, and one failure stops the whole run.~~ Fixed by **migration
  00049** (2026-12-25, see "Small fixes" below).

### Repo vs. live database (checked 2026-12-20)

A database built from the repo was compared with production (tables,
columns, constraints, indexes, policies, triggers, grants, functions, cron
jobs, storage buckets, realtime). They match, with two notes:

- `host_party_views` was callable by logged-out users on a from-scratch
  build. Production had been fixed by hand ("00016b" in its migration
  history, never committed). **Migration 00029** puts that fix in the repo
  (00027 and 00028 are the Detroit and campus demo data).
  It is a no-op on production (applied 2026-12-21 for the record).
- Four functions on production have their inline comments stripped
  (`create_next_parties`, `enforce_join_mode`, `notify_on_rsvp`,
  `record_party_view`); the code is identical.

The demo data has drifted from the seed (for example the Mario Kart party is
in Ferndale, MI on production). That's expected: the seed is for local and
CI use.

## Launch audit (2026-12-21)

A pass over security, accessibility, performance and error handling. What it
changed, and the rules it leaves behind:

**Security**
- Supabase's security scan is clean apart from two known items: `host_stats`
  is a security-definer view on purpose, and leaked-password protection is a
  dashboard toggle (needs the user).
- `/api/cron/reminders` refuses to run unless `CRON_SECRET` is set, and both
  API routes compare secrets in constant time (`src/lib/secrets.ts`).
- Links in emails are forced onto getspuds.com (`spudsLink`), so a notification
  can never carry someone else's URL.
- Search text is cleaned before it reaches the query (`searchTerm` in
  `src/lib/utils.ts`); commas and brackets used to break the search or change
  its meaning.
- Every response carries anti-framing and no-sniff headers (`next.config.ts`).
- `next=` redirects all go through `safeNext`; nothing redirects to a raw
  parameter.

**Errors**
- Server actions never show a raw database message. `userMessage()` in
  `src/lib/errors.ts` passes through the sentences our own triggers raise and
  maps everything else to plain words, logging the original. **Use it for any
  new action.**
- Real 404 and error pages (`not-found.tsx`, `error.tsx`, `global-error.tsx`),
  and a party-specific "This party isn't available".
- Every signed-in screen has a loading skeleton: `(app)/loading.tsx` is the
  default, with specific ones where the layout is known.
- Guests of a cancelled party get an in-app notice (migration 00038,
  `party_cancelled`; in-app only, no email).

**Accessibility** (rules are in DESIGN.md)
- `e2e-local/a11y.spec.ts` runs axe (WCAG 2.2 AA) over the main screens in
  light and dark, phone and desktop, plus keyboard-only tests for dialogs and
  leaving a review. It found 113 problems from five causes; all fixed.
- Not covered by a machine: a real screen reader (VoiceOver / TalkBack) and
  Safari. Worth ten minutes by hand before launch.

**Performance** (Lighthouse, phone profile, against production)
- Landing 99, party page 100 (signed out) and 93 (signed in).
- Discover was the outlier at 38, almost all of it the map. The map library
  (about 500 KB) now loads separately from the page (`next/dynamic` in
  `discover-explorer.tsx`), cutting Discover's up-front JavaScript from 701 kB
  to 202 kB so the list and search respond first. The lab score for the map
  itself is not trustworthy here (the test browser has no graphics chip);
  judge it on a real phone, or turn on Vercel Speed Insights. Measured on
  production after shipping: 54 (was 38), largest paint 3.2 s (was 6.0 s).
  Still open: a layout shift of 0.116 on Discover as the party rail settles
  (seen only on production, with the map running).
- `robots.txt` and `sitemap.xml` exist and are reachable; they used to
  redirect search engines to the login page.

**Shipped 2026-12-21** (main at `d6be0b9`), with migration 00038 applied to
production afterwards. Production's schema was compared with the repo
category by category and matches exactly.

**Left for later, on purpose**
- Supabase's performance scan flags row-security policies that call
  `auth.uid()` once per row. Harmless at this size; wrap them as
  `(select auth.uid())` when tables reach the tens of thousands of rows.
- The notification bell's label ("Notifications, 17 unread") doesn't contain
  its visible "9+". Screen readers get the better text; voice-control users
  can say "Notifications".

## Part 6 features (all shipped 2026-12-21)

- **Add to calendar.** Going guests and hosts get Google, Apple (.ics) and
  Outlook links right after "You're in!" and on the party page
  (`components/add-to-calendar.tsx`, `lib/calendar.ts`). The .ics comes from
  `/events/[id]/calendar`, which answers only the host and going guests
  because it carries the street address. Times are written in UTC.
- **"Your game" on the map.** A party featuring a game from the viewer's
  gaming profile gets a heart on its pin and "You play X" on its card
  (`yourGame()` in `lib/map-pins.ts`). The pin can't be browser-tested
  locally (the Mapbox token only works on getspuds.com); it was checked on
  the live site after shipping.
- **Home-screen install prompt** (`components/install-prompt.tsx`,
  `lib/install.ts`). Phones and tablets only, shown on the profile and right
  after RSVPing or publishing. Android uses the browser's own prompt, caught
  site-wide by a small script in the root layout (`install-capture.tsx`)
  because Chrome announces it once, early. iPhone gets the two taps spelled
  out. Never shown when already installed; "Not now" silences it for 90 days.
- **Invite-only parties** (shipped 2026-12-21, main `748ee54`; migration
  00039 applied to production). Decisions from the user: only the host
  invites; a forwarded link still needs a signed-in account and the host
  sees who opened it; "Request to join" stays a separate, optional setting.
  - `events.visibility` is `public` or `invite`, picked under "Who can see
    it?" in the wizard and edit form.
  - Hidden by row-level security, not just the app: the party row and its
    guest list are readable only by the host, people in
    `event_invite_access`, and guests (`can_see_party()`). Discover and clan
    pages also filter it out for people who are invited.
  - The host's share screen builds a link with `?invite=<code>`. The code
    lives in `event_invites`, readable only by the host. Opening the link
    signed in calls `redeem_party_invite()`, which records the person and
    lets them in. Signed out, they see a "private party" page that reveals
    nothing and sends them through login or signup and back.
  - Guests get no share screen and no Share button. An RSVP without an
    invitation is refused by a trigger, even with the party's id.
  - Link previews say only "Private party on Spuds".
  - The host can reset the link (`reset_party_invite()`); people already let
    in stay in.
  - No friend alerts. A repeating invite-only party stays invite-only and
    lets last time's guests see the next one.
  - Tests: `tests/db/invite-only.test.ts` (15) and
    `e2e-local/invite-only.spec.ts`.
  - Known limits: reviews of an invite-only party's host are public like any
    review (they name the reviewer and host, not the party's details); and
    switching a party from public to invite-only keeps existing guests but
    drops anyone who had only viewed it.

## Launch pack, Part B (all shipped 2026-12-21, main `5101df9`)

- **B1 Account deletion** (migration 00040, shipped 2026-12-21, main
  `748ee54`). The migrations went to production before the code this time,
  because the code reads `events.visibility`; **when new code needs a new
  column, apply the migration first.** Profile, Edit
  profile, Delete account; the dialog lists what goes and needs the
  username retyped. `deleteAccount` (profile/actions.ts) removes the
  member's uploaded images through the Storage API (SQL can't delete them),
  then calls `delete_my_account()`, which tells guests of upcoming parties,
  hands clans to another member, and deletes the sign-in record; foreign
  keys do the rest. Reports are kept without the account attached. Lands on
  `/goodbye`.
  - Found and fixed on the way: `reports_check` made it impossible to delete
    anyone who had been reported (the dashboard delete would have failed
    too). The rule now applies only when a report is filed.
  - `docs/legal/data-inventory.md` section 10 is the plain-language record
    of what goes and what stays.

- **B2 Legal pages** (shipped 2026-12-21, with the draft banner). `/terms`, `/privacy`,
  `/safety`, `/guidelines`, public and static, rendered at build time from
  the Markdown in `docs/legal/` by `src/lib/legal.ts` and
  `components/legal-page.tsx`. Edit the Markdown and the pages follow.
  - The converter hides everything meant for the founder and the lawyer:
    `[BUILD NOTE …]` and stand-alone `[LAWYER: …]` notes are dropped, the
    same markers inside a sentence become "[to be confirmed]", and a section
    left empty says "To be confirmed in legal review." A unit test runs it
    over the real drafts and fails if a note leaks.
  - **The draft banner and "noindex" stay until the lawyer signs off.** Then
    set `LEGAL_DRAFT = false` in `src/lib/legal-status.ts`.
  - Linked from the landing footer, the profile, the legal pages' own
    footer, "Safety tips" on every party page, and the host wizard. **Not
    linked from signup yet**, on purpose.
- **B3 Agreement at signup** (shipped switched off; migration 00041 is
  applied to production). With `NEXT_PUBLIC_SIGNUP_AGREEMENT=on` at build
  time, signup shows a required "I'm 18 or older and agree to the Terms and
  Privacy Policy" box (and a line under the Discord button), and the answer
  is saved in `profile_private.accepted_terms_at` / `accepted_terms_version`
  by `accept_terms()`, which stamps the database's clock and is the only way
  to write those columns. Discord and confirm-by-email signups are recorded
  when they finish setup. The age (18) and version live in
  `src/lib/legal-status.ts`.
  - To switch on: set the env var in Vercel and redeploy (00041 is already
    applied). To test
    it locally: `NEXT_PUBLIC_SIGNUP_AGREEMENT=on npm run build:test`, then
    run `e2e-local/legal.spec.ts` with the same variable.
  - Not built: asking existing members to accept, or re-asking when the
    version changes.

## Launch pack, Part C (shipped 2026-12-22, main `9839ceb`)

Migrations 00042 to 00045 are applied to production (before the code, which
reads `events.demo` and `app_settings`). Production's schema matches the
repo. The demo switch is on `show` and **nobody is an admin yet**: see
"Admins" below.

- **C1 Demo parties switch** (00042). `events.demo` is set by the database
  for parties hosted by a demo account. One setting, `app_settings`
  `demo_parties`, is `show`, `label` or `hide`:
  - `label`: demo parties carry an "Example" badge on cards and a note on
    the party page.
  - `hide`: they are left out of Discover, the map, clan pages and
    `/parties` for real members and visitors. Their links still open
    (labelled), and **the demo accounts still see them**, so the production
    tests and live demos keep working.
  - Flipped from `/admin`, at once, no deploy. Helpers in `src/lib/demo.ts`.
- **Admins** (00042). A row in `app_admins`. There is deliberately no way to
  add one from the app: in the Supabase SQL editor run
  `insert into app_admins (user_id) select id from profiles where username = '<name>';`
  Until someone is an admin, `/admin` is a 404 for everyone and the switch
  stays on `show`.
- **C2 Who invited each new member** (00043). `signup_sources`: the first
  party page a member opens in their first week, and the inviter from
  `?from=` if there was one. Written once by `record_signup_source()`,
  called from the party page. Private to the member.
- **C3 Public parties page** (`/parties`). Signed-out visitors see upcoming
  public parties within 40 miles of Detroit (`LAUNCH_AREA` in
  `src/lib/constants.ts`), with area and venue name, never an address.
  Linked from the landing page hero and in the sitemap.
- **C4 Share-again nudge** (00044). Hourly job `share-again-nudges`: a host
  whose party starts in 3 to 24 hours and still has spots gets one in-app
  notification that opens the share screen. Not for demo parties. No email.
- **C5 Numbers page** (`/admin`, 00045). Totals, eight weeks of signups,
  signups from an invite, parties posted, RSVPs, check-ins and parties with
  3 or more checked in, plus whose links brought the most members. Real
  people and real parties only; weeks start Monday, Detroit time. The
  functions check `is_admin()` again in the database.

## Live mode (shipped 2026-12-23, main `dafaf48`)

Using Spuds at the party: one-tap "I'm here" for going guests and a "Who's
here" list with bios and games in common, in place of "Who's going" while the
party is on. Spec, decisions and open questions: `docs/design/live-mode.md`.
Migration 00046 (applied to production) adds `check_in_myself()` and
`event_attendees.checked_in_by`. Code: `src/lib/live.ts`,
`events/[id]/live-section.tsx`, `live-controls.tsx`, and the live states in
`rsvp-panel.tsx`. Tests: `tests/db/self-check-in.test.ts`,
`e2e-local/live-mode.spec.ts`.

**Arrival prompt** (shipped 2026-12-23, main `d4504a8`; migration 00047
applied to production). Live mode needs guests to open Spuds when
they arrive, and there are no push notifications. So: a "Your party is on"
banner on every signed-in screen during the party, an in-app notification
when check-in opens (`arrival-prompts` job, every ten minutes), and one line
each in the day-before email and the calendar entry. Details in
`docs/design/live-mode.md`.

## Security fixes (shipped 2026-12-24; migration 00048 applied to production)

From a read-only security review. One migration, **00048_security_fixes**
(needs 00046 and 00047 first), plus app changes. The code shipped first and
00048 followed, because old code read `event_attendees(*)`, which fails once
00048 is in. Confirmed on 2026-12-25 (read-only): production has
`private.public_pin`, `party_presence`, `is_allowed_image_url` and
`event_attendees.checked_in_by`.

- **Map pins can't be averaged.** The public pin is now the same for every
  party a host holds at one address (a 200 m grid square, a secret-salted
  direction, 150–500 m off; `private.public_pin`, secret in
  `private.pin_secret`). It used to be random per party, so ten parties at
  home averaged back to the house. Existing pins are recomputed.
- **"City, ST" only.** `area_from_address()` returns null unless it finds a
  real US state and a city with no digits ("Joe's place, 123 Main St,
  Detroit MI 48201" used to give "123 Main St, Detroit MI"). Areas recomputed.
- **Pictures must be Spuds uploads.** CHECK constraints on
  `profiles.avatar_url`, `events.image_url`, `communities.image_url` via
  `private.is_allowed_image_url()`: Supabase Storage (our three buckets),
  local Storage, `cdn.discordapp.com` (Discord sign-in), `images.unsplash.com/photo-`
  (the clan form's stock pictures) and `api.dicebear.com` (demo/seed avatars).
  A signup with any other avatar URL just gets no avatar.
- **Photos lose EXIF/GPS before upload** (`src/lib/strip-metadata.ts`):
  redrawn on a canvas, rotated upright, longest side capped at 2560 px;
  JPEG stays JPEG, PNG/WebP become WebP (keeps transparency).
- **Buckets can't be listed.** The public read policy on `storage.objects`
  is gone (files still load by URL); you can list only your own folder.
- **Blocks work mid-party.** Blocking cancels the person's RSVP (going,
  waitlist, requested) to any of your parties that hasn't ended (no end time:
  6 h), so they lose the address, chat and check-in; invitations between the
  two are withdrawn both ways. Blocked people can't see your invite-only
  parties or your guest lists (`can_see_party`, which also ignores cancelled
  and declined RSVPs now), aren't re-invited to repeats, can't check in or
  review across the block. Still as before: the blocker's own RSVP to the
  other person's party stays.
- **Check-ins are private.** `checked_in_at`/`checked_in_by` can't be read
  through the API (table SELECT swapped for a column list; **a new
  `event_attendees` column must be added to that grant in a migration**, and
  `select("*")` on `event_attendees` fails: use `ATTENDEE_COLUMNS` from
  `src/lib/presence.ts`). The host and going guests get them from
  `party_presence(uuid[])`. The profile badge uses `showed_up_counts()`,
  which counts **finished parties only**, so it no longer ticks up while
  someone is at a party, and only those in the **last 12 months** (00052).
- Tests: `tests/db/security-fixes.test.ts`; `e2e-local/after-party.spec.ts`
  now expects the badge to wait until the party is over.

## Small fixes (shipped 2026-12-25, main `405891b`; migration 00049 applied to production, confirmed 2026-12-30)

Three things from the "noticed along the way" lists, none needing a
decision. **Migration 00049 can go before or after the code**: it only
changes how the hourly job behaves. Apply it to production following
"Applying a migration" below, then run the drift check.

- **Repeat control keeps up with quick taps.** On the host dashboard, a tap
  on a repeat option while the previous one was still saving used to be
  dropped. The control now saves the latest choice once the current save
  returns, and on an error goes back to what the server last agreed to.
- **The "create the next party" job can't be knocked over** (migration
  00049). It takes an advisory lock, so a second run waits instead of
  failing with a foreign-key error, and each series runs in its own block,
  so one broken series (an unknown timezone, say) is logged as a warning
  and the rest still get their next party. `tests/db/next-parties.test.ts`
  fails on the 00048 definition and passes on 00049; the browser test's
  retry loop is gone.
- **Sign-up says when a username is taken** instead of quietly giving out
  `name_1`. The form checks `profiles` first (public, read by anyone) and
  keeps what was typed. The trigger from 00010 still de-duplicates for
  Discord sign-ups and races. This reverses a small deliberate behaviour;
  easy to undo in `src/app/(auth)/actions.ts` if Chris prefers the old way.

## Interface audit (shipped 2026-12-25, code at `ed05b7b`; follow-ups to `5c7f336`)

A pass over every screen against `DESIGN.md` and a "say less, show less"
brief. No data, policy or route changed; 38 files, net 220 lines fewer.

- **Three shared pieces** in `src/components/ui/`: `PageHeader` (title,
  back link, one meta line, action), `BackLink` (the round back button,
  `overlay` for covers) and `EmptyState` (Spud, title, one sentence,
  optional button). Eleven screens built their own header before; seven
  built their own empty state.
- **Copy cut**: slogans under titles (host dashboard, Clans, Messages,
  Notifications, login, sign-up, start a clan, wizard step subtitles),
  the Discover greeting, the review form's "builds trust" line, the RSVP
  bar's "chat is open" line, the dashboard's roadmap line ("Still to
  come: Views, RSVP rate…"), the landing eyebrow. The review thank-you is
  now Spud plus "Thanks for your review" (two browser tests updated).
- **Shown once**: the party page no longer repeats the price in the
  facts list or "N going" beside the faces on desktop. Guest-count
  buttons in the RSVP bar are `Chip`s. Hosting cards use `Badge` instead
  of pink pills; the rating has no `★` character.
- **Forms**: the profile editor, edit-party form and wizard logistics
  step use `Field`; "Price ($, 0 = free)" is "Price" with a hint. The
  profile editor is no longer a card inside a card.
- **Labels**: no uppercase eyebrows (profile identity rows, Discover
  filter groups, the "or" divider, onboarding step counter). Clan roles
  read "Leader", not `owner`. "You lead this clan" is text, not a
  disabled button.
- **Contrast**: the last `/60` and `/80` text is gone (area picker, legal
  pages, bios, descriptions).
- **Guardrail**: six files left the emoji whitelist in
  `scripts/check-design.mjs`.
- **One line for the product** (shipped after, main `7151855` and
  `5c7f336`): the tab title, home-screen name, landing close and fallback
  share card all say "Find people to play with", the landing headline.
  "Find your player two" is gone from the app; the README still opens
  with it.
- **Login and sign-up fields have visible labels** (`Field`), with
  placeholders as examples and a hint for the username and password
  rules. Browser tests find those fields by label now, not placeholder.
- **Loading screens match their pages** (shipped 2026-12-30, main
  `03491d1`): Discover is the map and list, Profile the centred card;
  clans, a clan, the clan form, the host dashboard, chats and the party
  page have their own shapes. `profile`, `clans` and `messages` keep their
  list page in `(index)/` and `(app)/loading.tsx` is gone, so a tap shows
  one placeholder, not two (`e2e-local/loading.spec.ts`). URLs are
  unchanged.
- **Same ship:** Discover and the parties page use `EmptyState`; with
  nothing on anywhere, Discover no longer says to try different filters;
  a generated cover's title no longer runs under the tags on wide cards;
  `cn()` knows `rounded-card`, which used to lose to `rounded-xl`.

Verified: `tsc`, `lint:design`, unit (139), database (203) and the local
browser suite (196 passed, 8 skipped as before) on a fresh local stack;
before/after screenshots of 23 screens at 390, 768, 1024, 1280 and 1440.

Still open from the audit (each needs Chris): the landing
page's pulsing dots and the emoji reputation badges (`lib/constants.ts`)
stay by decision; `size-3.5` icons remain in a few places against the
two-sizes rule.

## Performance and cost pass (2026-12-25 to 28; shipping one PR at a time)

A pass over everything that costs money or makes people wait: repeated
database trips, over-fetching, missing caches, payloads, noisy jobs. Each
idea was measured before it was built, with a counting proxy in front of
the local Supabase and a browser visiting each screen as the demo user
Petey (`scripts/perf/`, see its README). Numbers below are requests to
Supabase per page load including the browser's prefetches, unless said
otherwise. "25 ms/hop" means the proxy added 25 ms to every database
response, roughly a Vercel function's distance to Supabase, so that
sequential round trips show up as time.

**What was found**

- Next prefetches every link in view, and for a dynamic route that is a
  server render of the signed-in layout (session check, profile,
  live-party lookup, unread count). The five tabs are always in view, so
  every page load rendered five more screens; lists rendered one more per
  card or face on screen. Discover: 30 requests, 17 of them prefetch; the
  party page: 65, 49 of them prefetch. The biggest multiplier by far.
- The live party page reloaded itself fully every 30 s per viewer: 34
  requests and two function runs per 65 s for one idle guest.
- The party page loaded in nine sequential rounds where two would do.
- The landing page checked the session on every visit only to redirect
  signed-in people, so it could never be a static page.
- Pictures: uploads had a one-hour cache life though their paths never
  change, so the image optimizer remade every size every hour; and the
  optimizer accepted pictures from any Supabase project.
- Discover selected every event column (description, rules, equipment
  travelled to every phone inside the page) and waited for the parties
  before fetching the block list.

**The PRs** (all CI-green; each carries its before/after numbers)

| PR | Change | Measured | Merge |
| --- | --- | --- | --- |
| #7 | Landing page prerendered; signed-in redirect in the middleware; middleware skips robots, sitemap, manifest, `/api` | `/` static (was dynamic); those files 1 → 0 Auth calls | no downside |
| #8 | Tabs prefetch on touch/hover/focus, list links not at all | Discover 30 → 14, Notifications 38 → 9, party page 65 → 37, sign-in 32 → 15 | **Chris decides**: a tapped tab shows its skeleton one round trip later |
| #9 | Discover names the card columns; block list in the same round | 254 → 229 ms at 25 ms/hop; page payload 37 → 32 KB | no downside |
| #10 | Party page loads in two rounds instead of nine | 249 → 175 ms at 25 ms/hop | no downside |
| #11 | Live mode polls `party_presence` from the browser, reloads only on change (full reload every 5 min) | 34 → 4 requests per 65 s; server renders 2 → 0 | no downside |
| #12 | Uploads cached a year; optimizer keeps copies 31 days; remote pattern pinned to our project | not measurable locally; settings verified in the build | no downside |
| #16 | Chat opens on the newest 200 messages, not the oldest (bug found on the way) | local chat of 255 messages: newest shown | no downside |
| #17 | After a tap, no second render: the action's own response already carries the re-rendered page, so the extra `router.refresh()` went | Follow 41 → 22 requests per tap, Join clan 28 → 15, "I'm here" 35 → 18 | no downside |
| #18 | Clan, conversation, own and public profile, host's party, edit and crew pages load in fewer sequential rounds | clan 258 → 222 ms median at 25 ms/hop; own profile 275 → 235 | no downside |

**The floor that is left.** With 100 ms per round trip every signed-in page
now lands at about 560 ms, and that is the `(app)` layout chain, not the
page: middleware session check, then the profile, then the live party and
the unread count, about five rounds. Branch `claude/10wh-auth-roundtrips`
(a681e0c, from an earlier session) cuts the two `GET /auth/v1/user` calls
by verifying the session token locally with `getClaims()`. That is an auth
change (a session revoked elsewhere keeps working for up to an hour), so it
waits for Chris, and it conflicts with the PRs above: port it after they
merge. PRs #13 and #14 (`host_stats` rewrite, attendee row-level security)
are migrations from that session and also wait for Chris.

**Ideas tried and dropped** (so nobody rebuilds them)

- Deduplicating `auth.getUser()` and the unread count with `cache()`:
  Next already memoizes identical GET/HEAD fetches within a render, so
  they were one request each. Layout and page render in parallel, so a
  shorter layout chain changes nothing. Measured: identical counts.
- Counting attendees with a PostgREST `(count)` embed: refused (42501),
  because `event_attendees` is granted by column.
- Rewriting the `host_stats` view (it joins a host's parties and reviews
  before aggregating): the cross product is parties × reviews per host,
  trivial at today's size. Revisit past a few hundred reviews.
- Bounding the hourly after-party job: it scans the events table, 16
  rows. Not worth a migration yet.
- One realtime channel for the two bells on Discover: one websocket already
  carries both. The real database cost is Realtime's WAL poller
  (152,704 calls in the statement stats, the top entry), which runs as long
  as any channel exists. Dropping realtime from the bell in favour of a
  refetch on focus is a product call ("live unread bell").

**Not built, for Chris**

- Mapbox: `parties-map.tsx` recreates the map (a billable map load, 50k
  free a month) whenever `parties`, `center` or `home` change: every 5
  minutes from the pin clock, and on every filter change because the
  server hands down a fresh `center` object. Fix: create the map once per
  mount and update markers in their own effect. Not built because the map
  only renders on getspuds.com (token referrer lock), so it can't be
  exercised locally or on a preview.
- Demo accounts get real emails: the dispatch trigger has no demo guard, so
  a notification for `*@demo.getspuds.com` posts to Resend and bounces.
  Volume today is nil (4 demo notifications ever, 1 email in 30 days), but
  bounces cost sender reputation. A one-line guard in the trigger is a
  migration.
- Provider usage pages couldn't be reached from the session: Vercel plan
  and function/image usage, Mapbox map loads, Resend volume. Supabase
  (free tier) was read directly: 16 MB database, 11 auth users (3 real),
  Auth session lookups and `GET /auth/v1/user` dominate request counts,
  most of it from the production e2e run after each push to main.

## Wide-screen layouts (built 2026-12-30, on the branch, not shipped)

Chris left the choice between three mocked-up options to the `designer`
agent, which picked per screen. The rule is in `DESIGN.md`, "Layout". From
1024px; below that nothing changed (compared pixel by pixel at 390 and 1023).

- **Messages**: chats on the left, the open chat on the right. The list
  moved to `messages/layout.tsx`, so it stays put between chats. A layout
  isn't loaded again on navigation: `ChatPanes` and `ChatRoom` call
  `router.refresh()` on return, on window focus and on each new message to
  keep the previews current.
- **Clans**: two cards per row. **Host dashboard**: parties, with the numbers
  beside them. **Profile**: identity on the left, games and reviews on the
  right. With nothing for the second column, each stays at 576px.
- `profile/hosting` keeps its list page in `(index)/`, and a hosted party has
  its own loading screen.
- Tests: `e2e-local/wide-screens.spec.ts`. In tests, look for messages inside
  `.chat-pane`: the list beside it repeats the latest one.

Found on the way and fixed: a chat loaded its **oldest** 200 messages, so a
longer one opened without the newest. It loads the latest 200 now; there is
no way yet to read further back.

Found on the way, not fixed:
- Inbox previews come from the latest 100 messages across all chats, so a
  quiet chat can say "Say hi" when it has messages (`chat-list.tsx`).
- The Host dashboard lists the furthest upcoming party first.
- Right after the server starts, a page occasionally logs React error 418
  (server and browser HTML differ) and redraws itself. About one in 150 loads
  on a cold start, the same on main `03491d1`. Cause not found.

Next candidates for a side column: a clan's page and a hosted party's page.

## Slop audit and bug fixes (shipped 2026-12-31, main `20e1170`; migration 00051 applied to production)

Every source and test file was read against a catalog of junk code. Two
changes came out of it, in separate commits.

**1. Bug fixes, with migration 00051** (applied 2026-12-31, just before the
code).

- **Late parties.** An end time earlier than the start now means the next
  day (`partyTimes()` in `src/lib/utils.ts`). Before, an 8 PM to 1 AM party
  was saved as ending before it began.
- **No end time** means four hours everywhere: `partyEnd()` in the app, and
  RSVPs, reviews and cancellation notices in the database (00051).
- **Timezones.** The database refuses one it doesn't know (00051), and the
  app falls back to Detroit through `knownTz()`. One bad row used to crash
  Discover for everyone.
- **Editing** reads the address itself and stops if that fails, so a save
  can't erase it.
- **Location** from onboarding is rounded to two decimals, about 1 km.
- **Blocks** now also cover clan member lists, "Who did you play with?",
  inbox previews and "invited you" cards. A block that fails says so.
- **Signed-out visitors** no longer get guests' names in the party page's
  code. The API still gives names and who is going to anyone with the
  public key; see the open item below.

**2. Low-risk cuts.** About 540 lines fewer, no behaviour meant to change.
The medium- and high-risk findings were left alone.
`tests/db/next-parties.test.ts` no longer leaves a party with a broken
timezone behind, which made `functions.test.ts` fail now and then.

Verified on a fresh local stack: types, design and migration checks, unit
(149), database (208, twice) and the local browser suite (208 passed, 8
skipped as before). 00051 applies twice.

## Open items / next steps

**Migration 00052 (2027-01-02): nothing to apply.** Production has run it
since 2026-12-25 under the name `00049_showed_up_window`, but the file never
reached the repo. It makes "Showed up to N parties" count the last 12 months;
Chris confirmed that on 2027-01-02. Found by comparing fingerprints by hand:
the nightly drift check can't see this kind of thing until `PROD_DB_URL` is
set ("Drift check" below).

**Needs a decision from Chris:**
- [ ] Guests' names and who is going can be read through the API without
      signing in (`profiles` and `event_attendees.user_id`). The pages hide
      them. Closing it means changing what the public party page and the
      share card are allowed to read.

**Needs the user (dashboard access):**
- [ ] Switch on the nightly drift check: five minutes, steps under
      "Drift check" below (a database password and one GitHub secret).
- [ ] Add `CRON_SECRET` to Vercel (any long random string). Until it is set
      the day-before reminder emails don't go out; see "Launch audit".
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

## Database migrations

Schema changes are numbered SQL files in `supabase/migrations/`, applied to
production by hand (a person, or an agent through the Supabase connector).
Nothing applies them automatically. Two things now guard that process:

- **`npm run lint:migrations`** (in CI's "Lint, test, build"): fails if a
  number is used twice, or if a migration already on `main` was edited,
  renamed or deleted. Production has run those; fix forward with a new file.
- **The drift check** (below): fails when production's schema and the
  migrations on `main` disagree.

### Applying a migration: the procedure

1. **Write it so it can be applied twice** (`create or replace`,
   `if not exists`, `drop ... if exists` before `create`). Say at the top
   what was wrong and what changes.
2. **Decide the order** relative to the code, and write it in the pull
   request or the checkpoint message:

   | The migration... | Apply it | Example |
   | --- | --- | --- |
   | only adds, tightens rules the live app already follows, or fixes a function | **before or after** the code | 00030 review count, 00031 RSVP rules |
   | adds something the new code needs (a table, column, function) | **before** the code ships | a new column the new page reads |
   | takes away or hides something the *old* code still uses | **after** the new code is live | 00022 dropped columns; 00035 hides RSVP notes |

   If one change needs both (move a column: add the new home, switch the
   code, drop the old one), split it into two migrations, like 00021/00022.
3. **Test it from zero.** `npm run db:reset && npm run test:db`, then the
   browser suite (`npm run build:test && npm run test:e2e:local`). CI does
   the same on every push.
4. **Apply it to production**, one file at a time, in number order. Through
   the Supabase connector use `apply_migration` with the file's name
   (without `.sql`) and its exact contents; or paste the file into the SQL
   editor. Never edit the SQL on the way in.
5. **Verify.** Run the drift check (Actions, "Database drift", "Run
   workflow"; or `npm run db:drift` locally). It must say "No drift". For
   a rule change, also try the forbidden thing once as a demo user.
6. **Record it**: note in the checkpoint message which files were applied
   and when.

### Rolling back

Migrations only go forward; there are no "down" files. To undo one:

- **A function, trigger, view or policy:** write a new migration that puts
  the previous definition back (copy it from the earlier migration that
  defined it) and apply that. Nothing is lost.
- **A new table, column or constraint:** a new migration that drops it,
  once no shipped code uses it.
- **Anything that deleted or rewrote data** (dropping a column, a
  backfill): can't be undone from the repo. Before applying one, copy what
  it touches (`create table private.backup_<name>_<date> as select ...`)
  and drop the copy a week later. The free Supabase plan keeps no
  point-in-time backups.
- **If the app is broken right now:** roll the code back first (Vercel,
  Deployments, the previous one, "Promote to Production"). That takes a
  minute; then fix the database calmly. Migrations in the "before or
  after" row never need this.

### Drift check

`npm run db:drift` builds nothing itself: it asks two databases to
describe their schema and compares the answers.

- The **repo side** is the local database from `npm run db:start` (in CI,
  built fresh from `supabase/migrations`).
- The **production side** is the live database.
- The description comes from `private.schema_fingerprint()` (migration
  00037): columns, constraints, indexes, row-level security, policies,
  grants, functions (a hash of the body, whose rights they run with, who
  may call them), triggers, views, scheduled jobs, storage buckets,
  realtime. Structure only, never data. Comments and spacing inside
  functions are ignored.

On a difference it exits 1 and prints, in plain words, what is missing on
production, what is different, what exists only on production, and which
migration file last mentioned each thing.

It runs as the GitHub workflow **"Database drift"** (`.github/workflows/
drift.yml`): every morning, whenever migrations change on `main`, and on
demand. Until the one-time setup is done it passes with a warning ("not
checked").

**One-time setup (needs Chris, about five minutes):**

1. Apply migration 00037 to production. It adds the function and a role,
   `drift_check`, that can call that one function and nothing else. The
   role is created without a login.
2. In the Supabase SQL editor, give the role a password (make up a long
   random one):
   `alter role drift_check with login password '...';`
3. In Supabase, "Connect", copy the **Session pooler** connection string
   (the direct one is IPv6-only and GitHub can't reach it). Replace the
   user `postgres.<project>` with `drift_check.<project>` and put in the
   password.
4. In GitHub: Settings, Secrets and variables, Actions, "New repository
   secret", name `PROD_DB_URL`, value that string.
5. Actions, "Database drift", "Run workflow". It should say "No drift".

An agent with the Supabase connector can check without any of that: run
`select private.schema_fingerprint()` there, save the result to a file,
and `npm run db:drift -- --live-file <file>`.

**State on 2026-12-21 (after shipping 961d663):** migrations 00029 to
00037 are applied to production, and production matches the repo exactly
in all 13 categories. The `drift_check` role exists but has no login yet,
so the scheduled check still reports "not checked" until the one-time
setup above is done.

### Don't use `supabase db push` (yet)

Supabase's own migration history on production is incomplete and uses
different names (nine entries, timestamps for versions). The CLI would
conclude that none of `00001`–`00037` has run and try to run them all
again. Until that history is repaired (a decision for Chris, together
with whether to apply migrations automatically on deploy), apply files
one at a time as above and trust the drift check, not the history table.

## Operational notes

**Operational gotchas learned the hard way:**
- **Fonts ship with the app** (`src/fonts`, loaded in `src/lib/fonts.ts`).
  Builds used to download them from Google and failed at random when Google
  hiccuped (twice in CI on 2026-12-20). Nothing is fetched at build time now,
  so the CI retry is gone; a failed build is a real failure.
- **`CRON_SECRET` must be set in Vercel.** The day-before reminder route
  (`/api/cron/reminders`) now answers 503 without it, instead of running for
  anyone who calls it. Vercel sends the secret automatically once it exists.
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
