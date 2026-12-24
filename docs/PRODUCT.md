# Spuds product principles

How Spuds should behave, so that people and Claude build it the same way.
The numbered decisions with dates live in `HANDOFF.md`, "Product
decisions". This file is the reasoning behind them. Visual rules are in
`DESIGN.md`; what must stay private is in `docs/SECURITY.md`.

Written 2026-12-24 from decisions Chris has made, and reviewed by him. Chris owns this
file: change it when a decision changes.

## What Spuds is for

Getting people into a room to play games together, and helping them come
back. A party that happened, with three or more people who showed up, is
the unit of success. Time spent in the app is not.

## Principles

1. **The party is the point, not the phone.** Anything Spuds asks for
   during a party should take seconds. If a feature needs attention at the
   table, it is the wrong feature.
2. **Hosts get no chores.** Hosting is the scarce thing. Don't add steps a
   host must do for the product to work (checking guests in, approving by
   default, filling in fields). Give them a way to fix mistakes, not a job.
3. **Guests act for themselves, in one tap.** No scanning, no codes, no
   forms, when a tap will do.
4. **Casual first.** No skill levels, no rankings between strangers. Price
   appears on the party page only, so browsing doesn't lead with cost.
5. **Help strangers become friends.** Show a face, a name and a short bio
   where people are about to meet. Features that help two guests talk beat
   features that help one guest browse.
6. **Growth is a shared link.** A party link posted in Discord or a group
   chat must show enough to say yes: host, who's going (faces), reviews.
   Never the street address.
7. **Email is rare and useful.** Only: waitlist promotion, a new RSVP to
   your party, a new review, the day-before reminder. Everything else is
   in-app. Spuds has no push notifications; don't design as if it does.
8. **Say "parties".** Never "events" in anything a person reads. Code,
   routes and tables keep `event`.
9. **Honest about what's real.** Demo parties can be labelled or hidden
   with one switch. Draft legal pages say they are drafts.
10. **Plain words.** Short labels, no jargon, no emoji in the interface.

## When principles conflict

Safety and privacy (`docs/SECURITY.md`) win over growth and convenience.
After that: the guest's and host's time at the party wins over anything
that makes the numbers look better.

## Not decided yet

- Whether a host's attendance figure should show while self check-in is a
  new habit.
- What shared activity comes next in live mode (scoreboard, bracket,
  end-of-night awards).
