/**
 * Who was at a party, for the after-party "who did you play with?" screen.
 * The database's after-party nudge uses the same rule
 * (supabase/migrations/00019_after_party.sql) — keep them in sync.
 *
 * Guests check themselves in, and not everyone remembers to, so a few
 * check-ins don't mean the rest stayed home. Only when the host did a roll
 * call themselves (at least one check-in made by the host) is the crew
 * narrowed to the people checked in. Otherwise it is everyone whose RSVP
 * was confirmed, so nobody is left out for forgetting to tap "I'm here".
 */

export type CrewAttendee = {
  user_id: string;
  status: string;
  checked_in_at?: string | null;
  /** who recorded it: the guest ("self") or the host */
  checked_in_by?: string | null;
};

export function partyCrew(
  party: { host_id: string; attendees: CrewAttendee[] },
  viewerId: string | null,
) {
  const going = party.attendees.filter((a) => a.status === "going");
  const tookAttendance = going.some((a) => a.checked_in_at && a.checked_in_by === "host");
  const present = tookAttendance ? going.filter((a) => a.checked_in_at) : going;

  const crew = [...new Set([party.host_id, ...present.map((a) => a.user_id)])];
  const isMember = viewerId !== null && crew.includes(viewerId);

  return {
    isMember,
    /** Everyone else in the crew, host first. */
    others: crew.filter((id) => id !== viewerId),
    basis: tookAttendance ? ("checked_in" as const) : ("going" as const),
  };
}
