# Host approval ("Request to join")

Status: spec, built on `feature/host-approval`. Decision from Chris
(2026-12-19): **every party at someone's home needs the host's approval.**
Parties at a public venue let the host choose, and default to instant.

## Goal

Make it safe to host a party in your living room. A host sees who someone
is (profile, games, reviews, "showed up to N parties") before that person
gets the street address.

- **Host job:** "Only let people I'm comfortable with into my home."
- **Guest job:** "Get into a party without feeling judged or left hanging."
- **Metrics:** host retention (hosts who host a 2nd home party), request
  → approval rate, time to decision, RSVP conversion on home parties
  (watch for a drop), safety reports per home party.

## Rules

| Where | Who can join | Can the host change it? |
| --- | --- | --- |
| At my place (home) | Host approves each guest | No, always on |
| At a venue | Anyone (default) or host approves | Yes, in the wizard and the edit form |

- The street address stays private until the guest is confirmed, as today.
  A request never reveals it, and a declined guest never sees it.
- Approving fills a spot if one is free, otherwise it puts the guest on the
  waitlist (they still get auto-promoted later).
- A pending request doesn't hold a spot. Spots left = capacity minus going.
- Declined is final for that party; the guest can't re-request. (Avoids
  pestering. Revisit if hosts ask for "undo".)
- A guest can withdraw a pending request.
- Requests and declines are visible only to the guest and the host, never
  on the public guest list or through the API.
- Enforced in the database, not just the UI: a guest can't write themselves
  in as "going" on an approval party.

## Flow

### Host: creating or editing a party (Logistics step)

1. New first field: **Where's the party?** Two chips: `At my place` ·
   `At a venue`.
2. At my place → note under the chips: "You'll approve each guest before
   they see your address." The name field becomes **Place name**
   (placeholder "Dana's apartment").
3. At a venue → a second choice, **Who can join?** `Anyone` ·
   `I'll approve each guest`. Name field stays **Venue name**
   (placeholder "Logan Arcade").
4. Preview step adds a line: "Guests request to join. You approve each one."

### Guest: party page

- Facts block (Ticket row) adds "Host approves each guest".
- Address hint becomes "Exact address shared once the host approves you".
- Button: `Request to join · 3 spots left` (or `Request to join` when full).
- Sheet: same "Bringing anyone?" chips. Message label changes to
  **Introduce yourself** with the hint "Hosts are more likely to say yes
  when they know a bit about you." Placeholder: "First timer, I main
  Kirby and I'll bring snacks". Button: `Send request`.
- After sending, the panel shows **Request sent** / "{Host} will review it.
  You'll get the address and the party chat once you're in." The bottom of
  the page offers `Withdraw request`.
- No share page redirect after a request (nothing to celebrate yet).
- **Approved:** in-app notification + email "You're in for {party}". Party
  page shows the normal "You're going!" state with the address and chat.
- **Declined:** in-app only, gentle: "{Party} is full up this time. Plenty
  of other parties nearby." Party page panel: **This one didn't work out**
  / "The host couldn't fit you in this time." with `Find another party`.
- Logged-out visitors see `Request to join` on the sign-up button.

### Host: reviewing requests

- Notification + email: "{Guest} wants to join {party}" linking to the
  party's manage page.
- Manage page (`/profile/hosting/[id]`): a **Requests (N)** section above
  Guests. Each row: avatar, name (links to their profile), +guests, their
  intro message in full, "Showed up to N parties" when they have any, and
  two buttons: `Decline` (outline) and `Approve` (primary). Rows leave the
  list once answered.
- Host dashboard list shows "N to review" next to a party with pending
  requests. The party page's host bar shows the same count on `Manage`.

## Copy

| Where | Text |
| --- | --- |
| Wizard chip | At my place / At a venue |
| Wizard note (home) | You'll approve each guest before they see your address. |
| Wizard (venue) | Who can join? Anyone / I'll approve each guest |
| Join button | Request to join · N spots left |
| Sheet message label | Introduce yourself |
| Sheet confirm | Send request |
| Pending | Request sent |
| Withdraw | Withdraw request / Withdraw your request? / Yes, withdraw |
| Declined | This one didn't work out |
| Host section | Requests |
| Host buttons | Approve / Decline |
| Notification to host | {Guest} wants to join {party} |
| Notification approved | You're in for {party}! The address is on the party page. |
| Notification declined | {Party} is full up this time. Plenty of other parties nearby. |

## Accessibility

Approve/Decline are real buttons with the guest's name in their
accessible label ("Approve Dana"). Status changes are announced with a
polite live region. Touch targets stay at least 44px.

## Privacy and safety check

- Address: unchanged rule, `going` only (migration 00018).
- Intro messages from requests are only readable by the host and the guest.
- Declined is never shown publicly; the guest's own panel says it kindly.

## Open questions for Chris

1. Repeating home parties: should guests the host approved last time be
   auto-approved next time? (Not built; they request again.)
2. Should requests expire if the host doesn't answer by the start time?
   (Not built; they just stay pending.)
3. Existing live parties are all treated as venue parties with instant
   join. Hosts can switch them in the edit form.

## Test with users

- Do guests read a request as rejection risk and bounce? Compare RSVP
  conversion on home vs venue parties.
- Do hosts feel the profile gives them enough to decide? What else would
  they want to see (mutual follows, verified phone)?
