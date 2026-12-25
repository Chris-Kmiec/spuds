import { partyEnd } from "./map-pins";

/**
 * The one-line record under a profile's name: "Hosted 4 parties · Been to
 * 12". Only parties that have happened count, so a new member with three
 * plans doesn't read as a regular. Pure, so it can be unit tested.
 */

type Timed = { start_time: string; end_time: string | null };

/** A party is over once its end time (or start + 4 h) has passed. */
export function hasEnded(p: Timed, now: number = Date.now()) {
  return partyEnd(p) <= now;
}

export function countFinished(parties: Timed[], now: number = Date.now()) {
  return parties.filter((p) => hasEnded(p, now)).length;
}

function parties(n: number) {
  return n === 1 ? "1 party" : `${n} parties`;
}

/**
 * "Hosted 4 parties · Been to 12", dropping a zero half, or "New to Spuds"
 * when there is nothing to say yet.
 */
export function profileLine(counts: { hosted: number; attended: number }) {
  const parts: string[] = [];
  if (counts.hosted > 0) parts.push(`Hosted ${parties(counts.hosted)}`);
  if (counts.attended > 0) {
    parts.push(
      counts.hosted > 0
        ? `Been to ${counts.attended}`
        : `Been to ${parties(counts.attended)}`
    );
  }
  return parts.length > 0 ? parts.join(" · ") : "New to Spuds";
}
