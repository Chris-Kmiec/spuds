/**
 * Host analytics math, kept pure so it's unit-tested. The dashboard feeds in
 * the host's parties (with attendee rows) and unique-viewer counts per party.
 */

export type AnalyticsAttendee = { user_id: string; status: string };
export type AnalyticsParty = { id: string; attendees: AnalyticsAttendee[] };

/** Anyone who said yes, including the waitlist. Cancelled RSVPs don't count. */
export function rsvpCount(attendees: AnalyticsAttendee[]) {
  // A request to join (answered or not) is an RSVP too: the viewer acted.
  return attendees.filter(
    (a) =>
      a.status === "going" ||
      a.status === "waitlist" ||
      a.status === "requested" ||
      a.status === "declined",
  ).length;
}

/**
 * Share of viewers who RSVP'd, 0–1. Null when there are no recorded views
 * (views only started being tracked after this shipped). Capped at 1, since
 * someone can RSVP from a link without a counted view (e.g. host invites).
 */
export function rsvpRate(rsvps: number, viewers: number): number | null {
  if (viewers <= 0) return null;
  return Math.min(1, rsvps / viewers);
}

export function hostAnalytics(
  parties: AnalyticsParty[],
  viewsByParty: Map<string, number>,
) {
  let viewers = 0;
  let rsvps = 0;
  let rsvpsOnViewedParties = 0;
  const partiesPerGuest = new Map<string, number>();

  for (const p of parties) {
    const partyViews = viewsByParty.get(p.id) ?? 0;
    const partyRsvps = rsvpCount(p.attendees);
    viewers += partyViews;
    rsvps += partyRsvps;
    if (partyViews > 0) rsvpsOnViewedParties += partyRsvps;
    for (const a of p.attendees)
      if (a.status === "going")
        partiesPerGuest.set(
          a.user_id,
          (partiesPerGuest.get(a.user_id) ?? 0) + 1,
        );
  }

  const guests = partiesPerGuest.size;
  const repeatGuests = [...partiesPerGuest.values()].filter(
    (n) => n >= 2,
  ).length;

  return {
    viewers,
    rsvps,
    // Only parties with tracked views, so older parties don't inflate it.
    rsvpRate: rsvpRate(rsvpsOnViewedParties, viewers),
    guests,
    repeatGuests,
    repeatRate: guests > 0 ? repeatGuests / guests : null,
  };
}

export function formatPercent(rate: number | null) {
  return rate === null ? "—" : `${Math.round(rate * 100)}%`;
}
