import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// `rounded-card` is our own token: without this, merging it with
// `rounded-xl` keeps both classes and the wrong one can win.
const twMerge = extendTailwindMerge({
  extend: { theme: { radius: ["card"] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Adds a value to a list, or takes it out if it is already there (chips). */
export function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export const DEFAULT_TZ = "America/Detroit";

/**
 * The timezone if this machine knows it, otherwise the default. Formatting a
 * date in an unknown zone throws, and one party with a bad zone would take
 * down every page that lists it.
 */
export function knownTz(tz: string | null | undefined): string {
  if (!tz) return DEFAULT_TZ;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TZ;
  }
}

/**
 * A party happens at a place, so its times always read in the venue's own
 * timezone — never the viewer's. Pass the party's `timezone` column.
 */
export function formatEventDate(iso: string, tz: string = DEFAULT_TZ) {
  return new Date(iso).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: knownTz(tz),
  });
}

export function formatEventTime(iso: string, tz: string = DEFAULT_TZ) {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: knownTz(tz),
  });
}

/** Short zone label (e.g. "CDT") so remote viewers aren't misled. */
export function timeZoneLabel(iso: string, tz: string = DEFAULT_TZ) {
  const part = new Intl.DateTimeFormat("en-US", {
    timeZone: knownTz(tz),
    timeZoneName: "short",
  })
    .formatToParts(new Date(iso))
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? "";
}

/** Offset (ms) of a timezone at a given instant. */
function tzOffsetMs(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: knownTz(tz),
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second")
  );
  return asUtc - date.getTime();
}

/** "2026-08-01" + "18:00" interpreted in `tz` → correct UTC instant. */
export function zonedToUtcIso(
  dateStr: string,
  timeStr: string,
  tz: string
): string {
  const naive = new Date(`${dateStr}T${timeStr}:00Z`);
  // Two passes so DST transitions resolve correctly.
  let utc = new Date(naive.getTime() - tzOffsetMs(naive, tz));
  utc = new Date(naive.getTime() - tzOffsetMs(utc, tz));
  return utc.toISOString();
}

/**
 * What a host typed → when the party starts and ends. There is one date
 * field, so an end time earlier than the start means the next day: 8 PM to
 * 1 AM ends after midnight, not nineteen hours before it began.
 */
export function partyTimes(
  date: string,
  startTime: string,
  endTime: string,
  tz: string
): { startIso: string; endIso: string | null; endsNextDay: boolean } {
  if (!date || !startTime) return { startIso: "", endIso: null, endsNextDay: false };
  const startIso = zonedToUtcIso(date, startTime, tz);
  if (!endTime) return { startIso, endIso: null, endsNextDay: false };
  const endsNextDay = endTime < startTime;
  let endDate = date;
  if (endsNextDay) {
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    endDate = next.toISOString().slice(0, 10);
  }
  return { startIso, endIso: zonedToUtcIso(endDate, endTime, tz), endsNextDay };
}

/** Latitude or longitude rounded to about a kilometre, all we keep of where a member is. */
export function roughCoordinate(degrees: number) {
  return Math.round(degrees * 100) / 100;
}

/** A UTC instant → the date/time inputs a host should see for `tz`. */
export function utcToZonedFields(iso: string | null, tz: string) {
  if (!iso) return { date: "", time: "" };
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: knownTz(tz),
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${hour}:${get("minute")}`,
  };
}

export function formatPrice(price: number) {
  return Number(price) === 0 ? "Free" : `$${Number(price).toFixed(0)}`;
}

/** Rough distance in miles between two lat/lng points. */
export function distanceMiles(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * The host's ready-to-paste invite, e.g. "Hosting Smash Night at Logan
 * Arcade. Thu, Oct 8 at 6:00 PM CDT. 28 spots open, come through!"
 * Names the venue or the city — never the street, since it goes public.
 */
export function invitePitch(party: {
  title: string;
  start_time: string;
  timezone: string;
  location_name: string | null;
  /** Public "City, ST" — never the street, since the invite goes public. */
  area: string | null;
  capacity: number;
  going: number;
}, voice: "host" | "guest" = "host") {
  const where = party.location_name?.trim() || party.area;
  const when = `${formatEventDate(party.start_time, party.timezone)} at ${formatEventTime(party.start_time, party.timezone)} ${timeZoneLabel(party.start_time, party.timezone)}`;
  const spots = Math.max(0, party.capacity - party.going);
  const call =
    spots === 0
      ? "It's full, but the waitlist is open."
      : spots === 1
        ? "1 spot left, grab it!"
        : voice === "guest"
          ? `${spots} spots open, come with me!`
          : `${spots} spots open, come through!`;
  const lead = voice === "guest" ? "I'm going to" : "Hosting";
  return `${lead} ${party.title}${where ? ` at ${where}` : ""}. ${when}. ${call}`;
}

/** Holds the post-OAuth destination across the Discord round trip. */
export const NEXT_COOKIE = "spuds_next";

/**
 * Where to send someone after auth. Only same-site paths — anything else
 * (absolute URLs, protocol-relative "//evil.com", backslash tricks) is an
 * open redirect, so it falls back.
 */
export function safeNext(
  value: string | null | undefined,
  fallback = "/discover"
) {
  if (
    !value ||
    !value.startsWith("/") ||
    /^\/[/\\]/.test(value) ||
    // Browsers drop tabs/newlines, so "/\t/evil.com" would become "//evil.com".
    /[\x00-\x1f]/.test(value)
  ) {
    return fallback;
  }
  return value;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * A party link that remembers who shared it ("Dana invited you"). Usernames
 * are public, so nothing private rides along.
 */
export function partyInvitePath(
  eventId: string,
  username?: string | null,
  /** an invite-only party's secret code; only ever the host's to share */
  inviteCode?: string | null,
) {
  const q = new URLSearchParams();
  if (username) q.set("from", username);
  if (inviteCode) q.set("invite", inviteCode);
  const query = q.toString();
  return query ? `/events/${eventId}?${query}` : `/events/${eventId}`;
}

/** The `invite` param, if it looks like one of our codes (32 hex characters). */
export function inviteCodeParam(invite: string | string[] | undefined) {
  const value = Array.isArray(invite) ? invite[0] : invite;
  return value && /^[a-f0-9]{32}$/.test(value) ? value : null;
}

/** The `from` param, if it's a well-formed username ([a-z0-9_], 3–24). */
export function inviterUsername(from: string | string[] | undefined) {
  const value = Array.isArray(from) ? from[0] : from;
  return value && /^[a-z0-9_]{3,24}$/.test(value) ? value : null;
}

/**
 * A search box's text, made safe to drop into a PostgREST filter
 * (`title.ilike.%…%`). There, commas separate conditions, brackets group
 * them, and % and * are wildcards, so they are replaced with spaces. Letters
 * in any language, numbers and ordinary punctuation inside words stay.
 */
export function searchTerm(value: string | null | undefined) {
  return (value ?? "")
    .replace(/[,()%*\\"':;{}[\]<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}
