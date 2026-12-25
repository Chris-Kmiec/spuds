---
name: verify
description: Check a Spuds change end to end before reporting it done or shipping it. Builds the app, runs every suite against a fresh local database, tries to break the change, and says exactly what was run and what it showed.
user-invocable: true
---

# Verify a Spuds change

Use this before saying a change is done, and always before a ship. It does
not ship anything. Shipping needs Chris's own "ship it" (see `HANDOFF.md`).

## 1. Get a clean local stack

The suites need Docker and the Supabase CLI (2.122.1).

```
npm run db:start      # local Supabase, writes .env.test.local
npm run db:reset      # rebuild the database from supabase/migrations
```

`db:start` is safe to run any time: it does nothing if the stack is up,
restarts the Docker daemon if a cloud machine restarted, and waits out
the "container is not ready" race. Stop any old `next-server` process
before building; a stale one serves old files and causes false failures.

## 2. Run everything

Run all of these. Do not skip one because the change "doesn't touch it".

| Command | What it checks |
| --- | --- |
| `npx tsc --noEmit` | Types |
| `npm run lint:design` | DESIGN.md rules (no emoji in UI chrome, etc.) |
| `npm run lint:migrations` | Migration file names, no number used twice, nothing already on main edited |
| `npm test` | Unit tests |
| `npm run test:db` | Who can see and do what, through the public API |
| `npm run build:test` | A production build against the local database |
| `npm run test:e2e:local -- --trace off` | Browser tests, phone and desktop, including accessibility |

In a cloud session set `E2E_CHROMIUM_PATH=/opt/pw-browsers/chromium` for
the browser tests.

**While you are still changing things**, don't pay for the whole suite
each time (it is about 3 minutes plus a build). Run the spec you touched
on one viewport, and the full table above once at the end:

```
npm run test:e2e:local -- e2e-local/rsvp.spec.ts --project=mobile --trace off
```

A change to `tests/`, `e2e-local/` or docs needs no rebuild. Only changes
under `src/` do.

A test that fails once and passes on rerun is a finding, not a pass. Find
out why before moving on.

## 3. Try to break the change

Tests passing is the floor. For what you changed:

- **Use it as each kind of person**: host, going guest, waitlisted guest,
  signed-in stranger, blocked user, signed-out visitor, demo account.
  `tests/support/world.ts` builds this cast.
- **Skip the app.** Call the table or function directly through the API as
  someone who shouldn't be allowed. The database must refuse, not the UI.
  Read `docs/SECURITY.md` for what must never leak.
- **Look at it.** Take a phone-sized screenshot of every screen you
  changed, light and dark. Check nothing is hidden under the bottom
  navigation or a fixed bar.
- **Edge cases**: empty lists, a full party, a cancelled party, a party
  that already ended, a very long name, two quick taps on the same button.
- **Copy**: "parties", never "events". Read `docs/PRODUCT.md`.

If you added a table, a column not everyone may read, or a function: the
case goes in `tests/db/` first.

## 4. If it has a migration

- It must apply twice without error (`npm run db:reset` proves once; run
  the file again by hand for twice).
- Decide and state the order against the code (before, after, or split),
  using the table in `HANDOFF.md`, "Applying a migration".
- New functions in `public`: revoke execute unless the app calls them.

## 5. Before a ship only

- The branch is a clean fast-forward of `origin/main`. If main moved,
  rebase and run section 2 again.
- GitHub checks on the branch tip are green: `node scripts/watch-ship.mjs`
  waits for them and prints the result. Don't write your own sleep loop.
- After the ship: `node scripts/watch-ship.mjs --main` waits for the
  checks on `main` and the Vercel production deployment. Then confirm the live
  pages you changed load, and
  `npm run db:drift` (or the "Database drift" workflow) says "No drift".

## 6. Report

Say, in plain language:

- **What you ran and what it showed**, with counts (for example "128 unit,
  170 database, 194 browser tests passed").
- **What you tried in section 3** and what happened.
- **What you did not verify**, and why. Never write "verified" for
  something you only read.
