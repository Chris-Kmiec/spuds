# Fable brief: launch pack

Owner: Chris (founder). Written 2026-12-21. Follows `docs/fable-brief.md`
(Parts 1–4 shipped). Do Part 6 of that brief first if it's not done, then this.

## Why

Spuds asks strangers to meet in person. Before the metro Detroit launch
(target Jan 4 2027, see `docs/launch-plan.md`), Chris needs:

1. **Legal drafts he can take to a lawyer.** Terms, Privacy, Safety and
   Community Guidelines, plus a memo of facts and open questions. Chris has no
   company yet (no LLC) and wants the lawyer to settle that too.
2. **The product changes those documents promise.** For example, a privacy
   policy that offers account deletion needs an account-deletion feature.
3. **The rest of the launch plan's build list.**

## Ground rules

- Same rules as `docs/fable-brief.md`: work on `claude/launch-readiness`,
  tests for every change, next free migration number from `supabase/migrations`
  (CI rejects reused numbers), nothing on `main` or the live database without
  Chris saying "ship".
- **You are not a lawyer and the drafts are not legal advice.** Write plain,
  honest drafts that describe what Spuds actually does, and put every legal
  judgement call in the lawyer memo as a question, not a decision.
- **Facts come from the code and the live schema, not assumptions.** Every
  data claim in the privacy draft must trace to a table, column, service or
  file. Read-only checks of production are fine.
- Plain English, short sentences, Spuds' voice (see `DESIGN.md`), but no
  jokes in legal text.

## Part A: legal drafts (do first, report before Part B)

Put everything in `docs/legal/`. Each document starts with a
`DRAFT FOR LEGAL REVIEW, NOT IN EFFECT` banner and a "last updated" line.

### A1. Data inventory (`docs/legal/data-inventory.md`)
Write this first. The other documents are built from it. One table: what we
collect, where it's stored, who can see it, why, how long we keep it, and
which outside service touches it. Start from what's known, then check every
row against the code and schema:

- **Account:** email and password (Supabase Auth), username, display name,
  avatar, bio, typed location label.
- **Precise location:** `profile_private.latitude/longitude`. Saved at
  onboarding or by Discover's browser location prompt, rounded to about 1 km
  on Discover. Only the user can read it.
- **Party data:**
  - the exact party address lives in `event_locations`, visible only to the
    host and going guests
  - public pins are offset 150–400 m
  - `events.area` is the public "City, ST"
- **RSVPs** (`event_attendees`), **private notes to hosts** (`rsvp_notes`),
  **check-ins** (`checked_in_at`).
- **Messages:** party chats and DMs (`messages`, `conversations`).
- **Reviews, reports, blocks, follows, clans, gaming profiles.**
- **Notifications and email:**
  - email sent through Resend (`src/lib/email.ts`)
  - `email_opt_in` and the unsubscribe token
- **Analytics:**
  - Vercel Web Analytics (`@vercel/analytics`)
  - party view counts in `party_views`, which uses a random `localStorage`
    visitor id (`src/app/(public)/events/[id]/view-tracker.tsx`)
- **Browser storage:** a `sessionStorage` map intro flag, the visitor id. No
  ad trackers. Confirm what cookies Supabase Auth sets.
- **Third parties that receive data:**
  - Supabase (database, auth, storage for uploaded images)
  - Vercel (hosting, analytics)
  - Mapbox (map tiles, search queries typed by hosts, the browser's IP)
  - Resend (email)
  - DiceBear (generated avatars)
  - Unsplash (cover images)

  Note where each one stores data, if their docs say.
- **What happens on account deletion today** (there is no deletion flow;
  see B1).

### A2. Terms of Service (`docs/legal/terms.md`)
Cover at least:
- who may use Spuds (age, see the memo)
- accounts and accurate info
- content users post and the licence Spuds needs to show it
- acceptable use (link the Community Guidelines)
- **in-person meetups:** Spuds introduces people and doesn't run, supervise or
  vet parties, hosts or venues
- **paid parties:** hosts set a price, but Spuds doesn't take payments today.
  Hosts are responsible for collecting money, any refunds and their own taxes.
- reporting, blocking and removing content or accounts
- disclaimers and limitation of liability
- ending your account
- changes to the terms
- contact

Leave the governing law, dispute resolution, liability cap and the legal
entity name as `[LAWYER: …]` placeholders.

### A3. Privacy Policy (`docs/legal/privacy.md`)
Built from A1:
- what we collect and why
- who sees what (especially location and addresses)
- service providers
- retention
- choices: email opt-out, location, block, delete account
- children
- security
- how to contact us

Write it to US expectations, and flag state-law questions (Michigan, CCPA if
users outside Michigan sign up) in the memo rather than guessing.

### A4. Safety page (`docs/legal/safety.md`)
User-facing, practical, not legalese:
- meet in public places first
- tell a friend where you're going
- the exact address shows only to going guests
- trust your gut and leave
- alcohol and age (bars are 21+)
- how to report and block
- in an emergency call 911, not Spuds
- tips for hosts: capacity, request-to-join, house rules

### A5. Community Guidelines (`docs/legal/community-guidelines.md`)
- what's not allowed (harassment, hate, threats, sexual content involving
  minors, scams, selling alcohol or drugs, unsafe venues)
- what happens when someone breaks the rules
- how reports are handled

Keep this consistent with the report reasons in the app.

### A6. Lawyer memo (`docs/legal/lawyer-memo.md`)
One page Chris can hand over. Include:
- what Spuds is, plus the A1 summary
- what's live today
- every `[LAWYER]` placeholder
- these open questions, plus any you find:
  - Should Chris form an LLC before public launch? What should it be named
    and where should it be registered?
  - Minimum age: 13, 16 or 18? Fable's recommendation is 18+ for launch,
    because the product is in-person meetups with strangers and some venues
    are bars. Give the reasoning.
  - Liability for injuries, property damage or crimes at parties. Do we need
    a waiver or click-through acknowledgement, or insurance?
  - Hosts charging money without Spuds processing payments. Any exposure?
    What changes if Spuds adds payments later?
  - Michigan and US privacy obligations at our size. Is a cookie or consent
    banner needed given only Vercel Analytics and a localStorage id?
  - DMCA agent registration for user content.
  - Moderation duties when a report involves a threat or crime.
  - Trademark: clearing the name "Spuds" and the logo.
  - Email rules (CAN-SPAM): physical mailing address requirement without
    a company.

**Stop after Part A and message the parent session with a summary.** Chris
reviews these before any of them appear on the site.

## Part B: product changes the documents rely on

### B1. Account deletion
Settings, then "Delete account":
- confirm by typing the username
- delete or anonymise the user's data as the privacy draft says
- keep reports about them for safety, if the memo flags it
- sign them out

Hosted upcoming parties need a decision (cancel and notify guests is the
default). Add DB tests.

### B2. Legal pages on the site
- Add `/terms`, `/privacy`, `/safety` and `/guidelines`, rendered from the
  `docs/legal` markdown or copied into page files.
- **Keep the draft banner** until Chris says the lawyer has signed off.
  Pages may be public with the banner, but don't link them from signup yet.
- Add a footer with the links on the landing page and the profile/settings
  area.
- Add a "Safety tips" link on the party page and the host flow.

### B3. Agreement at signup (build behind a flag, off)
"By creating an account you agree to the Terms and Privacy Policy", plus an
age confirmation matching the memo's answer. Store `accepted_terms_at` and
the version. Leave it switched off until the lawyer approves the wording.

## Part C: the rest of the launch build list

From `docs/launch-plan.md`, in this order:

1. **Hide demo parties at launch, or label them "Example".** Make it a single
   switch Chris can flip. Demo parties have ids `e0000000-…`, hosts
   `a0000000-…`, emails `*@demo.getspuds.com`.
2. **Save who invited each new user** (from the shared party link) for the
   referral numbers.
3. **Public parties page** for signed-out visitors (no street addresses).
4. **Share-again nudge** for hosts whose party isn't full a day before.
5. **Weekly numbers page** for Chris: signups, parties posted, RSVPs, turnout,
   invites to signups. Admin only.

Ship each part only when Chris says so.

## Report back

After Part A, after Part B and at the end, message the parent session with:
what's done, test results, anything that needs Chris, and the next free
migration number.
