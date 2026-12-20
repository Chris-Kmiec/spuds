# Brief: make Spuds launch-ready

For a fresh Claude Code session working on Spuds on its own over a long
stretch. Read this whole file first, then `HANDOFF.md`, `DESIGN.md` and the
agent files in `.claude/agents/`. Written 2026-12-20.

## Why this project

Spuds (https://getspuds.com) is a Next.js 15 + Supabase app for finding and
hosting in-person game nights and watch parties. Over the last few months it
went from a prototype to about 25 shipped features: map-first Discover, public
party pages, waitlists, Request to join, repeating parties, check-in, host
analytics, report and block, friend alerts, private addresses and more.

The way it gets tested hasn't kept up. Three gaps matter before Chris
promotes the site:

1. **Nothing tests a write.** The end-to-end suite (`e2e/core-loop.spec.ts`,
   about 20 tests) only *reads* the live site, so it is safe against
   production. No automated test ever RSVPs, requests, approves, blocks,
   reports, chats, checks in or reviews.
2. **Database changes are applied by hand.** Migrations live in
   `supabase/migrations/` (00001–00026) and are applied to the live project
   one at a time. Twice this month a migration everyone thought was applied
   wasn't (Sports, view tracking). Nothing detects that drift.
3. **Database security is verified by hand.** Most of the app's safety lives
   in Postgres: row-level security, `security definer` functions and
   triggers (blocking, private addresses, private profile fields, join
   approval). Each was checked once, manually, by impersonating users inside
   a transaction that is then rolled back. None of those checks are
   repeatable.

The goal: **every future change, by anyone, ships with confidence.** Leave
behind a test setup that catches regressions in the app *and* the database,
then use it to ship a few features quickly.

## How to work (non-negotiable)

- **Branch:** work on a branch, never directly on `main`. Every push to
  `main` deploys to production through Vercel.
- **Shipping:** never merge or push to `main` until Chris explicitly says so
  ("ship it"). Show screenshots or test output first. When he says ship it,
  fast-forward `main`, then watch both GitHub checks ("Lint, test, build"
  and "E2E against production") and the Vercel production deployment, and
  report the result.
- **The live database** (Supabase project `tgbpcugllzqnzuuihtvu`):
  - Read freely.
  - Apply a migration only when it is backward compatible with the live
    code, or when Chris has approved shipping the matching code. Say what
    you applied and verify it afterwards.
  - Never change or delete real user data. Two real users exist (`stella`,
    `praisethesats`); everyone else is a demo account
    (`*@demo.getspuds.com`, password `spudspass123`).
  - To test logic against live data, run it in one transaction that ends
    by raising an exception carrying the result. Everything rolls back.
    Delete `private.email_config` at the start of that transaction so no
    emails are queued. Confirm the rollback afterwards.
- **Supabase functions:** every new function in `public` is callable by
  `anon` and `authenticated` by default. Revoke execute unless the app calls
  it directly (see migration 00023).
- **Secrets:** don't commit them, and never put personal details in requests
  to outside services.
- **Commits:** clear messages, no model names in commits, code or docs.
- **Docs:** when something is done, update `HANDOFF.md`, and `DESIGN.md` for
  any UI rule.
- **Chris is a UX researcher and often on his phone.** Report in plain
  language: what changed, what was verified and how, what wasn't, and the
  one decision you need from him.

## Part 1: a real test database in CI (do this first)

- **Run a local Supabase in GitHub Actions** (Supabase CLI,
  `supabase start` with `supabase/config.toml`).
  - Apply all migrations from scratch, then `supabase/seed.sql`.
  - If a migration doesn't apply cleanly from zero, fix it with a new
    migration. Don't rewrite history: the live database has already run the
    old ones.
- **Make the app runnable against it:** local URL and anon key, and a
  service-role key for test setup only.
- **Seed fixtures for tests:** extend the demo seed or a test-only seed so
  each test can create its own users and parties and not depend on order.
- **Done when:** a CI job starts the stack, applies every migration and
  the seed, and runs a trivial query, all in a few minutes.

## Part 2: tests that actually do things

Run Playwright against the app on that test database: a new job, separate
from the read-only production suite, which stays. Cover the real user
journeys, with at least one test each:

- Sign up and onboarding, ending on Discover.
- Host creates a party (each party type), edits it and cancels it.
- RSVP with guests and a message; capacity fills and the waitlist
  promotes.
- **Request to join:**
  - request
  - host approves (going, or waitlist when full)
  - host declines, and the guest can't re-request
  - guest withdraws
  - the address and party chat unlock only when approved
- Block: blocked people can't RSVP, follow or DM each other, and each
  other's parties are hidden. Report a party and a person.
- Party chat and DMs. Check-in. Reviews after a party.
- Repeating parties: `create_next_parties()` makes the next one and
  notifies past guests.
- Notifications: new RSVP, join request, approval, waitlist promotion,
  friend going, follow.
- Run on a phone viewport too. The existing suite has `mobile` and
  `desktop` projects.

**Done when:** these run on every pull request and push, are stable (no
flakes across 5 repeated runs), and take under about 10 minutes.

## Part 3: database security tests

Turn the manual "who can see and do what" checks into an automated suite.
Use pgTAP, or SQL run through the Supabase client as each role. Cover every
table and every public function, as:

- a logged-out visitor
- a signed-in stranger
- a guest (going, waitlisted, requested, declined)
- the host
- a blocked user

Must include:

- Exact addresses (`event_locations`) are visible only to the host and
  going guests.
- `profile_private` is visible only to its owner.
- `reports` can't be read through the API.
- Requested and declined RSVPs are visible only to that guest and the host.
- Anon and authenticated can't execute any internal function
  (notification, email, waitlist and repeat helpers).

Also probe for holes. One known gap: the `event_attendees` UPDATE policy
has no `with check`. On an **open** party a user can set their own status to
`going` even when the party is full, which skips the capacity check the app
does in code. Write a failing test first, then fix it in a migration (a
trigger that enforces capacity, like `enforce_join_mode`). Look for others
like it.

**Done when:** the suite runs in CI and every check that's been done by
hand this month is now a test.

## Part 4: migration safety net

- **Drift check:** a CI check (or a script Chris can run) that compares the
  live database's applied migrations and schema with the repo's, and fails
  when they disagree. The Supabase CLI's `db diff` and migration list, or a
  schema dump comparison, are both acceptable.
- **A written procedure** in `HANDOFF.md` for applying a migration: order
  relative to shipping code, how to verify, how to roll back.
- **Optional:** apply migrations automatically on merge to `main`, but only
  if it can be made safe and Chris agrees. Ask him first.

## Part 5: audit and fix

A pass over every page, fixing what you find, not just listing it:

- **Security:** run Supabase's advisors, review server actions and API
  routes (`src/app/api/*`, especially the email route with its shared
  secret), and check that redirect `next=` parameters can't send users
  off-site.
- **Accessibility:** keyboard use, focus, labels, contrast in light and
  dark, tap target sizes.
- **Performance:** Lighthouse on a phone for the landing page, Discover
  and a party page. Fix the biggest wins.
- **Errors:** empty, loading and error states on every page. No raw
  database errors shown to users.

## Part 6: features, once Parts 1–3 are green

Build each with tests from the start, on the branch, then ask Chris to ship:

1. **Invite-only parties.**
   - A third "Who can join?" option (`events.join_mode`, see migration
     00026).
   - The party is hidden from Discover, the map, clan pages, the landing
     page and friend alerts.
   - Reachable only with the link, or by invitation from the host.
   - Link previews show only "Private party on Spuds".
   - Enforce the hiding in the database, the same way private addresses
     are.
2. **Add to calendar** after RSVP: Google, Apple (`.ics`) and Outlook.
3. **"Your game" marker on map pins** for parties featuring games from the
   viewer's gaming profile. See `docs/design/live-map.md`.
4. **Home-screen install prompt on phones.** Respect dismissal, and don't
   show it on iOS when already installed.

Use the designer agent (`.claude/agents/designer.md`) for any new screen,
and follow `DESIGN.md`, including the new Cards rules.

## Decisions to ask Chris about (don't guess)

- Automatic migrations on deploy (Part 4).
- Invite-only details: can guests forward the link, or only the host
  invite? Does approval also apply?
- Whether short cards in single-column lists should keep the reserved blank
  lines (see the Cards section of `DESIGN.md`).

## Things only Chris can do (remind him, don't block on them)

- Enable Analytics in the Vercel dashboard.
- Add `SUPABASE_SERVICE_ROLE_KEY` (day-before reminder emails) and
  `REPORTS_EMAIL` (report alerts) in Vercel.
- Turn on leaked password protection in Supabase Auth.
- Consider Supabase Pro: the free tier pauses after a quiet week and takes
  the site down.

## Order and checkpoints

Parts 1 → 2 → 3 → 4 → 5 → 6. Stop and report to Chris at the end of each
part, with what was done, test results, and anything that needs his
decision. Ship to `main` only when he says so.
