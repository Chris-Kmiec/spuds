---
name: verify
description: Check a Spuds change end to end before reporting it done or shipping it. Builds the app, runs every suite against a fresh local database, tries to break the change, and says exactly what was run and what it showed.
user-invocable: true
---

# Verify a Spuds change

Use this before saying a change is done, and always before a ship. It does
not ship anything. Shipping needs Chris's own "ship it" typed in this
session, then `npm run ship` (see `CLAUDE.md`).

## 1. Get a clean local stack

The suites need Docker and the Supabase CLI (2.122.1). In a cloud session
both can be gone at the start of every turn; `bash scripts/dev-up.sh`
brings them back (starts dockerd, installs the pinned CLI if missing,
runs `db:start`). Stop any old `next-server` before building: a stale one
serves old files and causes false failures.

```
bash scripts/dev-up.sh   # or: npm run db:start && npm run db:reset
```

## 2. Run everything

Run all of these. Do not skip one because the change "doesn't touch it".
Pipe long output through `tail` or `grep`; paste counts, not logs.

| Command | What it checks |
| --- | --- |
| `npx tsc --noEmit` | Types |
| `npm run lint:design` | DESIGN.md rules (no emoji in UI chrome, etc.) |
| `npm run lint:copy` | People read "parties", never "events" |
| `npm run lint:migrations` | Names, no number used twice on any open branch, nothing already on main edited |
| `npm test` | Unit tests |
| `npm run test:db` | Who can see and do what, through the public API |
| `npm run build:test` | A production build against the local database |
| `npm run test:e2e:local -- --trace off` | Browser tests, phone and desktop, including accessibility |

In a cloud session set `E2E_CHROMIUM_PATH=/opt/pw-browsers/chromium` for
the browser tests.

A test that fails once and passes on rerun is a finding, not a pass. Run
that one spec with `--repeat-each 5` before rerunning the whole suite;
two "flakes" in this suite were real bugs. Never add a retry, a skip or a
try/catch around an assertion to get green. An external fetch that flakes
(fonts, images) is removed, not retried.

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

Some things can only be checked on production (the map and its pins, the
link-preview image, Discover's layout shift). Say so in the report under
"Not verified"; don't verify them by mock-up.

## 4. If it has a migration

- It must apply twice without error (`npm run db:reset` proves once; run
  the file again by hand for twice).
- Decide and state the order against the code (before, after, or split),
  using the table in `HANDOFF.md`, "Applying a migration". Migrations the
  new code needs go first; a mixed state between a push and its migration
  is a gap to report, not a detail.
- New functions in `public`: revoke execute unless the app calls them.

## 5. Before a ship only

- The branch is a clean fast-forward of `origin/main`. If main moved,
  rebase and run section 2 again.
- GitHub checks on the branch tip are green.
- `npm run ship` does the push and confirms the remote took it. After it:
  the Vercel production deployment succeeded, the live pages you changed
  load, both checks on `main` passed, and `npm run db:drift` (or the
  "Database drift" workflow) says "No drift".

## 6. Report

In the shape `CLAUDE.md` gives (Done, Ran, Not verified, Branch,
Decision):

- **Ran** has counts (for example "128 unit, 170 database, 194 browser
  tests passed") and what section 3 tried.
- **Not verified** names what you did not run or see, and why. Never write
  "verified" for something you only read.
- **Decision** is one question. Everything else waits in `HANDOFF.md`.
