# Spuds security principles and threat model

What Spuds protects, from whom, and what it deliberately does not worry
about. Read this before changing a table, a policy, a function, or
anything that shows one person's information to another.

Written 2026-12-24 from decisions already made and tested, and reviewed by Chris. He
owns the decisions; `tests/db/` enforces them.

## The risk that matters most

Spuds sends strangers to a real address, sometimes a home. The worst
outcomes are physical: someone who shouldn't know where a party is finds
out, or someone a guest has blocked can still find or follow them.
Everything below is ordered by that.

## What must never leak

| Information | Who may see it |
| --- | --- |
| Street address and exact map position of a party | The host and guests whose RSVP is "going". Nobody else, signed in or not. Others get the venue name, the city, and a public pin 150 to 500 m away. Every party at the same address gets the same pin, so pins can't be averaged back to a home. |
| Who is at a party right now (check-ins) | The host and going guests, through `party_presence()`. Never someone on the other side of a block. |
| An invite-only party (that it exists, anything in it) | The host and people who opened its invite link while signed in |
| Email address, and everything in `profile_private` | That person only |
| RSVP notes; requested and declined RSVPs | That guest and the host |
| Reports | Nobody through the app |
| Who blocked whom | The blocker only. Blocked people are hidden from each other's lists in both directions. |
| Party chat and direct messages | Participants only |
| Who invited a member | The member only |
| Admin numbers and the demo switch | Admins (`app_admins`) only |

## What is public on purpose

Decided, so don't "fix" it:

- A party's host, title, time, city, venue name, reviews, and the faces of
  who's going, to anyone with the link, signed out included.
- Names on the going list, to signed-in members.
- The public parties page: area and venue name, never an address.

## Who we defend against

1. **A curious visitor**, signed out, with a party link.
2. **A signed-in stranger** who skips the app and calls the API directly
   with their own valid session. Assume this always. The browser holds a
   public key; every table and function is reachable.
3. **A blocked or removed person** trying to see or reach someone again.
4. **A guest or host overstepping**: editing someone else's row, checking
   in for another person, back-dating a record, making themselves admin.
5. **Bulk scraping** of profiles or party locations.
6. **Our own mistakes**: a new function left callable, a new column on a
   table everyone can read, a secret in the repo.

## Rules for building

- **The database enforces it, not the UI.** Row-level security on every
  table. A check in a React component or server action is a convenience.
- **New function in `public`: revoke execute** from `public`, `anon` and
  `authenticated` unless the app calls it, then grant only what's needed.
  Elevated functions pin `search_path`.
- **Test first.** A new table, a column not everyone may read, or a
  function gets a case in `tests/db/` that fails before the migration.
  `catalog.test.ts` fails on any table without row-level security or any
  unlisted callable function.
- **Records people could fake are written by the database**: check-in
  time and who checked in, terms acceptance, signup source.
- **Redirects** go through `safeNext`. Never redirect to a URL from input.
- **Errors** shown to people go through `src/lib/errors.ts`; raw database
  messages stay in logs.
- **Secrets** live in Vercel and Supabase settings. Never in the repo, in
  a migration, or in a request to an outside service. The service-role key
  is used only in server routes that need it.
- **Live data**: read freely; never change or delete real people's rows.
  Test against production only inside a transaction that rolls back.
- **Uploads**: own folder, images only, 5 MB.
- **Pictures come from Spuds.** Avatar, cover and clan picture URLs must
  pass `private.is_allowed_image_url()`, so nobody can plant an image that
  logs who viewed it.
- **`event_attendees` is readable by column.** A new column there is
  unreadable through the API until it is granted, on purpose. Select
  explicit columns, never `*`.

## Risks we know about and accept for now

- **A removed or deleted person can sign up again.** Nothing identifies
  them after deletion. Raised with the lawyer.
- **A guest can tap "I'm here" from home.** The host can undo it; self and
  host check-ins are stored separately so they can be compared.
- **Leaked-password protection is off** in Supabase Auth (needs a paid
  plan).
- **No rate limiting in the app's own code.** Sign-in and API limits are
  whatever Supabase applies.

## What we don't spend effort on

Don't be conservative about these:

- Demo accounts and demo parties (`*@demo.getspuds.com`). They are fixtures
  with a published password.
- Hiding information that is public on purpose (above).
- Attackers with access to Vercel, Supabase or GitHub accounts. That is an
  account-security problem, not an app one.
- Compliance regimes Spuds isn't subject to. Legal questions go in
  `docs/legal/lawyer-memo.md`, not into code.
