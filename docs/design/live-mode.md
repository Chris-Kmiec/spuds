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
- **The host** heads the list, sees "Guests check themselves in. You can do
  it for them.", and has a Check in or Undo button on each row.
- **Everyone going sees the list before checking in.** Hiding it would push
  people to tap "I'm here" from the sofa (designer's flag).
- **Blocked people** are left out, in both directions. This now applies to
  every guest list on the party page, not only live mode.
- The list refreshes every 30 seconds while the page is showing.
- `checked_in_by` records `self` or `host`. A host confirming a self
  check-in makes it `host`. A guest can't undo a host's check-in.

## Open questions

1. **Should a self check-in count the same as a host's?** Today both count
   toward "Showed up to N parties", the host's attendance number and the
   founder's "checked in" count. They are stored separately, so this can be
   changed without losing anything.
2. **What gets people to open Spuds on arrival?** There are no push
   notifications. Candidates: the host saying so, a line in the day-before
   email, a line in the party chat when the party starts.
3. **Presence is as public as the guest list.** Anyone who can read a
   party's guest list can read who has checked in. That is the same
   exposure as the "going" list (already a question in the lawyer memo),
   but it is now real-time. Tightening both to signed-in members, or to
   guests only, is one change.

## Not built yet (from the first conversation)

A pinned note from the host, what's being played now, a scoreboard or
bracket, and end-of-night awards with a shareable recap.

## Test with users

1. Do guests open Spuds on arrival unprompted, and what gets them to?
2. Does a bio or shared game start a conversation, or does being listed
   feel exposing?
3. How accurate is self check-in against the host's own count?
