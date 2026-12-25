# Live mode: using Spuds at the party (2026-12-22)

**Why:** Spuds did nothing for guests while a party was happening, so there
was no reason to open it at the door. Live mode gives three short moments:
arriving ("I'm here"), meeting people ("Who's here", with a bio and a game in
common), and leaving (the existing "Who did you play with?" card).

**Founder's decisions:** one tap to check in, no code to scan; show who's
here with a short bio, to help people become friends.

## What's built (first slice)

- **When:** 30 minutes before the start until the party ends (four hours
  after the start if no end time). Only for the host and guests who are
  going. `isLiveNow()` in `src/lib/live.ts`; the same window is enforced by
  `check_in_myself()` in migration 00046.
- **"I'm here":** the sticky bar becomes one full-width button. After the
  tap it reads "You're here · 6 of 7 here" with a Party chat button, and
  focus moves to the list. "Not here? Undo" sits under the list.
- **"Who's here (N)"** replaces "Who's going" during live mode. Each row:
  avatar, name ("+1" for friends they brought), Host or You badge, bio
  clamped to two lines, then one caption: "You both play Catan", or "Plays
  Catan, Halo" when nothing is shared. No bio and no games: name only.
  Never "No bio yet". A tap opens the profile.
- **"On their way (N)":** going but not checked in, shown quietly.
- **The host has nothing to do.** They head the list and see "Guests check
  themselves in as they arrive. Nothing for you to do." There are no
  per-guest buttons on this screen; a "Fix the list" link opens their guest
  page, where they can still check someone in or undo it. (Founder's
  decision, 2026-12-22: checking everyone in is too much to ask of a host.)
- **Everyone going sees the list before checking in.** Hiding it would push
  people to tap "I'm here" from the sofa (designer's flag).
- **Blocked people** are left out, in both directions. This now applies to
  every guest list on the party page, not only live mode.
- The list refreshes every 30 seconds while the page is showing.
- `checked_in_by` records `self` or `host`. A host confirming a self
  check-in makes it `host`. A guest can't undo a host's check-in.

## Open questions

1. **Self check-ins count the same as the host's** (decided: check-in is
   the guests' job). One consequence is handled: a few guests tapping "I'm
   here" no longer means the rest stayed home. "Who did you play with?" and
   its nudge only narrow to checked-in people when the host made a check-in
   themselves; otherwise everyone confirmed is included. Still open: the
   host's attendance figure now reflects how many guests tapped, which will
   read low while the habit is new.
2. **What gets people to open Spuds on arrival?** There are no push
   notifications, so the prompt is in four places (built 2026-12-23,
   migration 00047):
   - a banner at the top of every signed-in screen while your party is live,
     with an "I'm here" button (`components/live-party-banner.tsx`,
     `lib/live-party.ts`)
   - an in-app notification when check-in opens, from a job that runs every
     ten minutes (`send_arrival_prompts()`)
   - a line in the day-before reminder email
   - a line in the calendar entry, since calendar reminders do reach a phone
     at the right moment
   Still worth testing with real guests: which of these, if any, they act on.
3. ~~**Presence is as public as the guest list.**~~ Closed by migration
   00048 (2026-12-24): check-in times are no longer readable through the
   API. The host and going guests get them from `party_presence()`; a
   signed-in stranger with the guest list sees who is going, not who has
   arrived. The "going" list itself is still as public as before (a
   question in the lawyer memo).

## Not built yet (from the first conversation)

A pinned note from the host, what's being played now, a scoreboard or
bracket, and end-of-night awards with a shareable recap.

## Test with users

1. Do guests open Spuds on arrival unprompted, and what gets them to?
2. Does a bio or shared game start a conversation, or does being listed
   feel exposing?
3. How accurate is self check-in against the host's own count?
