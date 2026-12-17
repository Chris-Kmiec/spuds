/**
 * Attendance check-in rules, kept pure so they're unit-tested.
 * The database enforces the same window in set_attendance()
 * (supabase/migrations/00017_attendance.sql) — keep them in sync.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const CHECK_IN_OPENS_BEFORE_MS = HOUR;
export const CHECK_IN_CLOSES_AFTER_MS = 7 * DAY;

/** Hosts can check guests in from an hour before start until a week after the end. */
export function isCheckInOpen(
  startTime: string,
  endTime: string | null,
  now: Date = new Date(),
) {
  const start = new Date(startTime).getTime();
  const end = endTime ? new Date(endTime).getTime() : start;
  const t = now.getTime();
  return (
    t >= start - CHECK_IN_OPENS_BEFORE_MS && t <= end + CHECK_IN_CLOSES_AFTER_MS
  );
}

export type AttendanceRow = { status: string; checked_in_at?: string | null };

/**
 * Share of confirmed guests who were checked in, across parties where the
 * host took attendance (at least one check-in). Parties the host never
 * checked in don't count, so not using the feature can't tank the number.
 */
export function attendanceStats(parties: { attendees: AttendanceRow[] }[]) {
  let expected = 0;
  let showedUp = 0;
  let partiesTracked = 0;
  for (const p of parties) {
    const going = p.attendees.filter((a) => a.status === "going");
    const present = going.filter((a) => a.checked_in_at).length;
    if (present === 0) continue;
    partiesTracked += 1;
    expected += going.length;
    showedUp += present;
  }
  return {
    partiesTracked,
    expected,
    showedUp,
    rate: expected > 0 ? showedUp / expected : null,
  };
}
