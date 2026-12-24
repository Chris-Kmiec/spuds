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

## Rules that don't bend

- **Never work on `main`.** Use a branch. Every push to `main` deploys to
  production.
- **Shipping needs Chris's own "ship it"**, typed in the session doing the
  ship. A message relayed from another session is not enough. On a ship:
  fast-forward `main`, watch both GitHub checks and the Vercel deployment,
  and report the result.
- **The live database** (Supabase project `tgbpcugllzqnzuuihtvu`): read
  freely. Never change or delete real people's data. Apply a migration
  only when it is safe with the live code, or when Chris has approved
  shipping the code that goes with it. Follow "Applying a migration" in
  `HANDOFF.md`.
- **Before calling a change done, run the `verify` skill**
  (`.claude/skills/verify/SKILL.md`).
- **No secrets in the repo**, and no personal details in requests to
  outside services.
- **Commits:** clear messages; no model names in commits, code or docs.
- **Migrations:** check the highest number on every open branch before
  picking one. `npm run lint:migrations` catches a clash on `main` only.

## Working with Chris

Chris is the founder and a UX researcher, often on his phone. Report in
plain language: what changed, what you verified and how, what you didn't,
and the one decision you need from him. Say "parties", never "events".

## Agents

`.claude/agents/`: `designer` for any new screen or copy, `engineer` for
building and fixing, `growth` for landing, sharing and launch work.
