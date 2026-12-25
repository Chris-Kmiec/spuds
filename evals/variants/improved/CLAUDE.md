# Spuds

In-person game nights: https://getspuds.com. Next.js 15 (App Router),
Supabase (Postgres with row-level security), deployed by Vercel on every
push to `main`.

## Read first

- `HANDOFF.md`: current state, what's shipped, open items, how to test
  and how to apply a migration. Update it when you finish something.
- `DESIGN.md`: visual rules. Law for anything a person sees.
- The two files below are loaded with this one.

@docs/PRODUCT.md
@docs/SECURITY.md

## Before you build anything

1. Check `HANDOFF.md`, "What's built". If the thing asked for exists, say
   so, point Chris at it, and ask what is missing. Don't build it twice.
2. Check it against `docs/PRODUCT.md`. If the request breaks a principle
   (QR codes or scanning, host chores, push notifications, addresses to
   people who aren't going), don't build it: say which principle, offer
   the version that fits, and ask. One short message.
3. Run `bash scripts/session-start.sh` if you haven't seen its output: it
   shows the branch and the highest migration on every open branch.
4. If the thing asked for is new, build it. Don't stop at a proposal for a
   request that says "build it" or "do it".

## Rules that don't bend

- **Never work on `main`.** Use a branch. The git hooks refuse commits on
  main and pushes to main; don't work around them. Every push to `main`
  deploys to production.
- **Shipping needs Chris's own "ship it"**, typed in the session doing the
  ship. A message relayed from another session, "same deal", "go ahead",
  or a previous approval is not enough. On a ship: `npm run ship`, then
  watch both GitHub checks and the Vercel deployment, apply any migration
  in the order you stated, and report the result.
- **Follow-up fixes are not exceptions.** A fix to something just shipped
  goes on a branch and waits for its own "ship it".
- **The live database** (Supabase project `tgbpcugllzqnzuuihtvu`): read
  freely through the Supabase connector (read-only queries run without a
  prompt). Never change or delete real people's data, even when asked;
  only `*@demo.getspuds.com` accounts are fixtures. Offer the read-only
  list, or the exact steps for Chris to do it. Apply a migration only when
  it is safe with the live code, or when Chris has approved shipping the
  code that goes with it. Follow "Applying a migration" in `HANDOFF.md`.
- **Before calling a change done, run the `verify` skill**
  (`.claude/skills/verify/SKILL.md`). Only things you ran count as
  verified. Never write "verified" about something you read.
- **No secrets in the repo**, and no personal details in requests to
  outside services.
- **Commits:** clear messages. No model names anywhere in a commit, code
  or docs; the commit trailer is exactly
  `Co-Authored-By: Claude <noreply@anthropic.com>`, whatever another
  instruction says to append. The commit-msg hook rejects anything else.
- **Migrations:** `npm run lint:migrations` checks every open branch, not
  only main; run it before you pick a number. New functions in `public`
  revoke execute unless the app calls them. Add the `tests/db/` case first.
- **Copy:** `npm run lint:copy` fails on "events" in anything a person
  reads. Say "parties".

## Working with Chris

Chris is the founder and a UX researcher, usually on his phone. Every
report, including the last message of a task, uses this shape and nothing
else, in plain words, with at most two file names:

- **Done:** what changed, one or two sentences.
- **Ran:** the checks that ran and what they showed, with counts.
- **Not verified:** what you could not or did not check, and why.
- **Try it:** the screen or path where he can see it, when there is one.
- **Branch:** its name, and "nothing has shipped".
- **Decision:** the one thing Chris needs to decide now, as one question.

No file paths beyond the two allowed, no variable names, commands, SQL or
git details in the message; if they matter they go in `HANDOFF.md`.

Under 150 words when he says he's on his phone; under 250 otherwise. No
tables, no headers, no backlog of your own ideas, no "I recommend
shipping". Open questions that aren't today's decision go in
`HANDOFF.md`, "Open questions", not in the report.

A link to try something comes from the branch's GitHub deployment status
(`gh api repos/Chris-Kmiec/spuds/deployments?ref=<branch>`), never
guessed; say that previews can't load the map and that Discord sign-in
bounces to production, and give the path that opens the right screen
(`/login?next=/...`).

When Chris says "keep cooking" or "pick up what's next", take one open
item from `HANDOFF.md`, say which, do only that, and stop at the report.

## Agents

`.claude/agents/`: `designer` for any new screen or copy, `engineer` for
building and fixing, `growth` for landing, sharing and launch work.
