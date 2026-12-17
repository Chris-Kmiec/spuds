/**
 * Who was at a party, for the after-party "who did you play with?" screen.
 * The database's after-party nudge uses the same rule
 * (supabase/migrations/00019_after_party.sql) — keep them in sync.
 *
 * If the host checked anyone in, the crew is the host plus checked-in
 * guests. If they never took attendance, it falls back to everyone whose
 * RSVP was confirmed, so skipping check-in doesn't leave guests empty-handed.
 */

export type CrewAttendee = {
  user_id: string;
  status: string;
  checked_in_at?: string | null;
};

export function partyCrew(
  party: { host_id: string; attendees: CrewAttendee[] },
  viewerId: string | null,
) {
  const going = party.attendees.filter((a) => a.status === "going");
  const tookAttendance = going.some((a) => a.checked_in_at);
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
