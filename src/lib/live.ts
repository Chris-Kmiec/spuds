/**
 * Party mode timing, kept pure so it's unit-tested.
 * Party mode opens an hour before the start (people are on their way) and
 * stays open two hours after the end (stragglers, "who was the guy in the
 * Ganon hat"). The "Live" badge only shows while the party is actually on.
 */

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

export const LIVE_OPENS_BEFORE_MS = HOUR;
export const LIVE_CLOSES_AFTER_MS = 2 * HOUR;

function bounds(startTime: string, endTime: string | null) {
  const start = new Date(startTime).getTime();
  // A party without an end time is treated as three hours long.
  const end = endTime ? new Date(endTime).getTime() : start + 3 * HOUR;
  return { start, end };
}

/** True while the party is on: from its start to its end. */
export function isLiveNow(
  startTime: string,
  endTime: string | null,
  now: Date = new Date(),
) {
  const { start, end } = bounds(startTime, endTime);
  const t = now.getTime();
  return t >= start && t <= end;
}

/** True while party mode is open: an hour before start to two hours after the end. */
export function isPartyModeOpen(
  startTime: string,
  endTime: string | null,
  now: Date = new Date(),
) {
  const { start, end } = bounds(startTime, endTime);
  const t = now.getTime();
  return t >= start - LIVE_OPENS_BEFORE_MS && t <= end + LIVE_CLOSES_AFTER_MS;
}

/** One line for the top of party mode: where the party is in its evening. */
export function livePhase(
  startTime: string,
  endTime: string | null,
  now: Date = new Date(),
): { phase: "soon" | "live" | "wrapped"; label: string } {
  const { start, end } = bounds(startTime, endTime);
  const t = now.getTime();
  if (t < start) {
    const mins = Math.max(1, Math.round((start - t) / MIN));
    return {
      phase: "soon",
      label: mins >= 60 ? "Starts in about an hour" : `Starts in ${mins} min`,
    };
  }
  if (t <= end) return { phase: "live", label: "Happening now" };
  return { phase: "wrapped", label: "That's a wrap" };
}

/** A maps link that works on iPhone, Android and desktop. */
export function directionsUrl(address: string) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}

/** Quick status messages a guest can drop into the party chat. */
export const ON_MY_WAY = {
  omw: "On my way!",
  late: "Running a bit late, still coming.",
} as const;
export type OnMyWayKind = keyof typeof ON_MY_WAY;

export const NOW_PLAYING_MAX = 80;
export const ARRIVAL_NOTE_MAX = 280;

/**
 * PostgREST filter for parties that haven't ended yet: end time still ahead,
 * or (no end time) started less than three hours ago. Use with .or().
 */
export function notEndedFilter(now: Date = new Date()) {
  const n = now.toISOString();
  const threeHoursAgo = new Date(now.getTime() - 3 * HOUR).toISOString();
  return `end_time.gte.${n},and(end_time.is.null,start_time.gte.${threeHoursAgo})`;
}
