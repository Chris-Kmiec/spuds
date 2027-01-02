import { distanceMiles, knownTz } from "./utils";

/**
 * What a map pin says at a glance, from real party data only (see
 * docs/design/live-map.md). Pure so it can be unit tested.
 */

/** Parties without an end time are treated as running this long. */
export const DEFAULT_PARTY_HOURS = 4;
/** "Starting soon" parties pulse like live ones. */
const SOON_MS = 2 * 60 * 60 * 1000;
/** How far "near you" reaches (the Discover default radius). */
export const NEAR_MILES = 25;

export type PinParty = {
  id: string;
  start_time: string;
  end_time: string | null;
  timezone: string;
  capacity: number;
  going: number;
  latitude: number | null;
  longitude: number | null;
};

/**
 * The earliest start a party that is still on could have: Discover and the
 * public /parties page list parties until they end, and a party set up in
 * the app ends the day it starts, so anything that started more than a day
 * plus DEFAULT_PARTY_HOURS ago is over. Filtering on this lets the database
 * read from the start_time index instead of walking every past party.
 */
export function earliestLiveStart(now: number) {
  return new Date(now - (24 + DEFAULT_PARTY_HOURS) * 3600_000).toISOString();
}

export function partyEnd(p: Pick<PinParty, "start_time" | "end_time">) {
  return p.end_time
    ? new Date(p.end_time).getTime()
    : new Date(p.start_time).getTime() + DEFAULT_PARTY_HOURS * 3600_000;
}

export function isLive(p: Pick<PinParty, "start_time" | "end_time">, now: number) {
  return new Date(p.start_time).getTime() <= now && now < partyEnd(p);
}

/** Live, or starting within two hours: these get the pulse. */
export function isHappening(
  p: Pick<PinParty, "start_time" | "end_time">,
  now: number
) {
  const start = new Date(p.start_time).getTime();
  return isLive(p, now) || (start > now && start - now <= SOON_MS);
}

/** Calendar day (YYYY-MM-DD) of an instant in the party's timezone. */
function dayIn(ms: number, tz: string) {
  return new Date(ms).toLocaleDateString("en-CA", { timeZone: knownTz(tz) });
}

export function isTonight(
  p: Pick<PinParty, "start_time" | "end_time" | "timezone">,
  now: number
) {
  return (
    isLive(p, now) ||
    dayIn(new Date(p.start_time).getTime(), p.timezone) === dayIn(now, p.timezone)
  );
}

/**
 * The pill under a pin: "Live", a time today ("8 PM"), "Tomorrow", a weekday
 * within the week ("Sat"), else nothing (far-off parties stay quiet).
 */
export function pinLabel(
  p: Pick<PinParty, "start_time" | "end_time" | "timezone">,
  now: number
): string | null {
  if (isLive(p, now)) return "Live";
  const start = new Date(p.start_time).getTime();
  const tz = p.timezone;
  if (dayIn(start, tz) === dayIn(now, tz)) {
    return new Date(start)
      .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: knownTz(tz) })
      .replace(":00", "");
  }
  if (dayIn(start, tz) === dayIn(now + 86_400_000, tz)) return "Tomorrow";
  if (start - now < 7 * 86_400_000)
    return new Date(start).toLocaleDateString("en-US", { weekday: "short", timeZone: knownTz(tz) });
  return null;
}

/**
 * "Your game": the first of the party's games that is also in the viewer's
 * gaming profile, or null. Names are compared loosely (case and spacing), as
 * hosts and players type them by hand.
 */
export function yourGame(
  partyGames: string[] | null | undefined,
  favourites: string[] | null | undefined
): string | null {
  if (!partyGames?.length || !favourites?.length) return null;
  const key = (g: string) => g.trim().toLowerCase().replace(/\s+/g, " ");
  const mine = new Set(favourites.map(key));
  return partyGames.find((g) => g.trim() !== "" && mine.has(key(g)))?.trim() ?? null;
}

/** Fullness signal for the pin badge. */
export function fullness(p: Pick<PinParty, "going" | "capacity">) {
  if (p.capacity > 0 && p.going >= p.capacity) return "full" as const;
  if (p.capacity > 0 && p.going / p.capacity >= 0.8) return "almost" as const;
  return null;
}

type Point = { latitude: number | null; longitude: number | null } | null;

function milesFrom(origin: Point, p: PinParty) {
  if (
    origin?.latitude == null ||
    origin.longitude == null ||
    p.latitude == null ||
    p.longitude == null
  )
    return null;
  return distanceMiles(origin.latitude, origin.longitude, p.latitude, p.longitude);
}

/**
 * Which pins pulse: happening parties, nearest first, at most three (one
 * ambient loop per screen, kept calm). Without a location, soonest first.
 */
export function pulsingIds(parties: PinParty[], origin: Point, now: number, max = 3) {
  return parties
    .filter((p) => isHappening(p, now))
    .map((p) => ({ p, d: milesFrom(origin, p) ?? Infinity }))
    .sort(
      (a, b) =>
        a.d - b.d ||
        new Date(a.p.start_time).getTime() - new Date(b.p.start_time).getTime()
    )
    .slice(0, max)
    .map((x) => x.p.id);
}

export type NearbySummary =
  | { kind: "tonight"; count: number; live: number; targetId: string }
  | { kind: "next"; when: string; targetId: string }
  | null;

/**
 * The chip over the map: "3 parties near you tonight · 1 live", or, when
 * nothing is on tonight, the next party near you. Near = NEAR_MILES of the
 * viewer (everything counts when we don't know where they are).
 */
export function nearbySummary(
  parties: PinParty[],
  origin: Point,
  now: number
): NearbySummary {
  const near = parties
    .map((p) => ({ p, d: milesFrom(origin, p) }))
    .filter((x) => x.d == null || x.d <= NEAR_MILES)
    .filter((x) => partyEnd(x.p) > now);
  if (near.length === 0) return null;

  const byDistance = (a: { d: number | null }, b: { d: number | null }) =>
    (a.d ?? 0) - (b.d ?? 0);
  const tonight = near.filter((x) => isTonight(x.p, now));
  if (tonight.length > 0) {
    const live = tonight.filter((x) => isLive(x.p, now));
    const target = (live.length ? live : tonight).slice().sort(byDistance)[0];
    return {
      kind: "tonight",
      count: tonight.length,
      live: live.length,
      targetId: target.p.id,
    };
  }

  const next = near
    .slice()
    .sort(
      (a, b) =>
        new Date(a.p.start_time).getTime() - new Date(b.p.start_time).getTime()
    )[0].p;
  const when = `${pinLabel(next, now) ?? new Date(next.start_time).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: knownTz(next.timezone) })} ${
    new Date(next.start_time)
      .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: knownTz(next.timezone) })
      .replace(":00", "")
  }`;
  return { kind: "next", when, targetId: next.id };
}

/**
 * The pill actually drawn on the map: only for parties that are live,
 * today or tomorrow, so the soonest stand out and clustered pins don't
 * bury each other in labels.
 */
export function mapPill(
  p: Pick<PinParty, "start_time" | "end_time" | "timezone">,
  now: number
): string | null {
  const start = new Date(p.start_time).getTime();
  if (!isLive(p, now) && start - now > 36 * 3600_000) return null;
  const label = pinLabel(p, now);
  return label && /^(Live|Tomorrow|\d)/.test(label) ? label : null;
}

export type ScreenPoint = { id: string; x: number; y: number };

/**
 * Groups pins that would overlap on screen. Greedy: points earlier in the
 * list (pass the most important first, e.g. live, then soonest) anchor a
 * group and pull in every ungrouped point within `radius` pixels. Ids in
 * `keep` (the selected pin) always stay on their own.
 */
export function groupOverlapping(
  points: ScreenPoint[],
  radius = 44,
  keep: ReadonlySet<string> = new Set()
): string[][] {
  const groups: string[][] = [];
  const used = new Set<string>();
  for (const p of points) {
    if (used.has(p.id)) continue;
    used.add(p.id);
    const group = [p.id];
    if (!keep.has(p.id)) {
      for (const q of points) {
        if (used.has(q.id) || keep.has(q.id)) continue;
        if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 <= radius ** 2) {
          used.add(q.id);
          group.push(q.id);
        }
      }
    }
    groups.push(group);
  }
  return groups;
}

/**
 * What the map opens on when we know where the viewer is: their
 * neighbourhood, not the whole city. Returns the parties to frame with
 * them: everything within `radiusMiles` (nearest first, at most `max`),
 * or just the nearest party when none are that close. Pins further out
 * are still on the map, a pan or a group tap away.
 */
export function neighbourhoodIds(
  parties: Pick<PinParty, "id" | "latitude" | "longitude">[],
  origin: { latitude: number; longitude: number },
  radiusMiles = 3,
  max = 6
): string[] {
  const ranked = parties
    .filter((p) => p.latitude != null && p.longitude != null)
    .map((p) => ({
      id: p.id,
      d: distanceMiles(origin.latitude, origin.longitude, p.latitude!, p.longitude!),
    }))
    .sort((a, b) => a.d - b.d);
  const close = ranked.filter((x) => x.d <= radiusMiles).slice(0, max);
  if (close.length) return close.map((x) => x.id);
  // Nothing in the neighbourhood: the nearest party, if it's still "near
  // you". Further than that, framing it would fling the map across states.
  return ranked.filter((x) => x.d <= NEAR_MILES).slice(0, 1).map((x) => x.id);
}
