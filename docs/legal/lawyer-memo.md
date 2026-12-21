> **DRAFT FOR LEGAL REVIEW, NOT IN EFFECT**
>
> Last updated: 2026-12-21
>
> From: Chris Kmiec, founder of Spuds. For: counsel. Prepared with an AI
> assistant from the product's code and database. None of the attached
> drafts is legal advice, and none is published.

# Spuds: memo for legal review

## What Spuds is

Spuds (getspuds.com) is a free website where people find and host
**in-person game nights** ("parties"): video games, board games, watch
parties, sports. A host posts a party with a place, time and capacity.
Guests RSVP, join a group chat, and see the street address once they are
going. Afterwards guests can review the host.

**Strangers meet in person, sometimes in private homes and sometimes in
bars.** That is the main source of risk.

## Where things stand

- **No company exists.** Chris runs Spuds as an individual. No LLC, no
  insurance, no registered trademark.
- **Live but pre-launch.** Two real users plus demo accounts. Public launch
  in metro Detroit is planned for **4 January 2027**.
- **No money changes hands through Spuds.** Hosts can show a price; any
  payment is between host and guest.
- **No age check and no terms today.** Signup asks for an email and
  password, or Discord sign-in. Nothing is agreed to.
- **One-person moderation.** Reports go to Chris; there are no staff and no
  admin tools yet.

## What data Spuds holds (full table: `data-inventory.md`)

- **Public to anyone:** profile (username, name, photo, bio, typed area,
  gaming preferences), parties (not the street address), who is going to
  which party, reviews, follows, clan membership.
- **Restricted:** a party's exact address (host and going guests only),
  notes to hosts, messages (participants only), email address and an
  approximate location rounded to about 1 km (the user only), reports
  (Spuds only).
- **Not collected:** payment details, ID, date of birth, contacts,
  advertising identifiers.
- **Tracking:** one sign-in cookie; cookieless page analytics (Vercel); a
  random id in browser storage to count party views. No ad trackers.
- **Providers:** Supabase (database, sign-in, images), Vercel (hosting,
  analytics), Mapbox (maps), Resend (email), Discord (optional sign-in),
  Unsplash (stock photos).
- **Retention:** nothing is deleted on a schedule. Self-serve account
  deletion is built and about to ship. Reports are kept after
  deletion.

## Attached drafts

`terms.md`, `privacy.md`, `safety.md`, `community-guidelines.md`. They
describe what the product does today. Where they describe something not yet
built, a `[BUILD NOTE]` says so.

## Questions

**1. Company.** Should Chris form an LLC before public launch? Under what
name, and registered where (Michigan, where he and the first users are, or
elsewhere)? Does anything need to be assigned to it (domain, code, the
name)?

**2. Minimum age: 13, 16 or 18?** Our recommendation is **18 and over for
launch**, because:
- the product's purpose is meeting strangers in person, including in
  private homes
- some parties are in bars, which are 21 and over
- under-18s raise parental consent, COPPA (under 13) and a much higher duty
  of care, with one person moderating
- 18 can be lowered later; raising it later means removing users

If 18: is a self-declared checkbox at signup enough, or should we collect a
date of birth? What must we do if we learn a user is under age?

**3. Liability for what happens at parties** (injury, property damage,
assault, theft, drink-driving after a party). Does the "we introduce people,
we don't run parties" language in Terms section 6 hold up? Do we need:
- an assumption-of-risk or release clause, and is it enforceable in Michigan
- a click-through acknowledgement at signup, or at each RSVP
- anything specific for hosts (premises liability, social-host alcohol
  liability)
- insurance, and of what kind, before launch

**4. Hosts charging money.** Hosts can show a price and collect it
themselves. Does that expose Spuds (money transmission, consumer
protection, tax, ticketing rules)? What would change if Spuds processed
payments or took a fee later?

**5. Privacy law.** At this size, which obligations apply: Michigan law,
CCPA/CPRA and other state laws if people outside Michigan sign up, and
anything federal? Specifically:
- Is a cookie or consent banner needed, given only a sign-in cookie,
  cookieless analytics and a random id in browser storage?
- Is saving an approximate location (about 1 km), on request, treated as
  precise geolocation anywhere?
- Do we need written data processing agreements with the providers above?
- Should we set retention limits (messages, reports, old parties)?
- May we keep reports after an account is deleted, and for how long?
- What must we do, and how fast, after a data breach?

**6. Copyright.** Users upload photos. Should we register a DMCA agent
before launch, and what should the notice procedure say? Can that be done
without a company?

**7. Moderation duties.** When a report describes a threat or a crime:
- what are we required to do, and what should we avoid doing
- when may or must we go to the police, and share user data with them
- what are our duties for child sexual abuse material (reporting to NCMEC)
  even though the service is for adults
- should we promise response times, outcomes or an appeal, or stay silent
- does Section 230 cover our role, and does anything we do put that at risk
  (for example featuring parties, or the "trusted host" language we might
  add)

**8. Trademark.** Is "Spuds" clear to use for this service, and should we
file for the name and the mascot logo? Any conflict to worry about?

**9. Email (CAN-SPAM).** Our emails are notifications about a user's own
parties, each with an unsubscribe link; no marketing. Are these
"transactional"? Do they need a physical mailing address, and what can Chris
use for that without a company (he would rather not publish his home
address)?

**10. Found while drafting.**
- **Public by default.** Profiles, guest lists, follows and reviews are
  readable by anyone on the internet, signed in or not. Is that acceptable
  if disclosed, or should guest lists be limited to signed-in members?
- **Discord sign-in** gives us a Discord id, username, avatar and email.
  Anything to disclose beyond the privacy draft?
- **Reviews** of hosts are public and written by guests. Defamation
  exposure, and do we need a way for hosts to respond or dispute?
- **Banned or deleted users coming back.** Once an account is deleted we
  keep nothing that identifies the person, so a report about them no longer
  says who it was about and nothing stops them signing up again. May we, or
  should we, keep an identifier (for example a hashed email) for people
  removed for safety reasons?
- **Deleting a host** deletes their parties and everyone's chat in them;
  deleting a user removes their messages from others' conversations. Any
  problem with that, or with keeping them instead?
- **Arbitration.** Chris's instinct is plain Michigan law and courts, no
  arbitration clause. Agree?
- **Accessibility.** We test against WCAG 2.2 AA. Is an accessibility
  statement worth adding?

## Placeholders to fill

| Placeholder | Where | Needs |
| --- | --- | --- |
| Legal entity name and mailing address | Terms (intro, 17), Privacy (intro, 12) | Question 1, 9 |
| Minimum age | Terms 2, Privacy 1 and 8, Guidelines | Question 2 |
| Content licence scope | Terms 4 | Review |
| Assumption of risk / release / acknowledgement | Terms 6 | Question 3 |
| Paid parties | Terms 7 | Question 4 |
| DMCA agent and procedure | Terms 10 | Question 6 |
| Disclaimers | Terms 11 | Drafting |
| Liability cap and carve-outs | Terms 12 | Drafting |
| Indemnity | Terms 13 | Review |
| Governing law, venue, arbitration | Terms 16 | Question 10 |
| Provider list and processing agreements | Privacy 4 | Question 5 |
| Cookie banner | Privacy 5 | Question 5 |
| Retention limits; keeping reports | Privacy 6 | Question 5 |
| State privacy rights | Privacy 7 | Question 5 |
| Visitors outside the US | Privacy 10 | Review |
| Child-safety wording and reporting | Guidelines | Question 7 |
| Response-time and appeal promises | Guidelines | Question 7 |
| Safety page as a possible guarantee | Safety | Question 3 |
| Contact email | All | Chris to choose |
| Where providers store data | Inventory 9, Privacy 10 | Chris to confirm in each dashboard |
