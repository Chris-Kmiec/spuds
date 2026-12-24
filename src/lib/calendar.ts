/**
 * "Add to calendar": one party as a Google link, an Outlook link, or an .ics
 * file (Apple Calendar and everything else).
 *
 * The caller decides what goes in `location`. Pass the street address only
 * for someone the database already shows it to (the host and going guests).
 */
export type CalendarParty = {
  id: string;
  title: string;
  start_time: string;
  end_time: string | null;
  /** venue name and, for going guests, the address */
  location: string | null;
  hostName: string | null;
  /** absolute link back to the party page */
  url: string;
  cancelled?: boolean;
};

/** Parties without an end time are pencilled in for three hours. */
const DEFAULT_HOURS = 3;

export function partyEnd(party: Pick<CalendarParty, "start_time" | "end_time">) {
  if (party.end_time) return new Date(party.end_time);
  return new Date(new Date(party.start_time).getTime() + DEFAULT_HOURS * 3_600_000);
}

/** 2027-01-04T19:00:00.000Z -> 20270104T190000Z */
function stamp(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function describe(party: CalendarParty) {
  return [
    party.hostName ? `Hosted by ${party.hostName} on Spuds.` : "A party on Spuds.",
    // Calendar reminders are the one alert that reaches a phone at the right
    // moment, so the entry says what to do on arrival.
    "When you arrive, open the link and tap I'm here to see who's there.",
    party.url,
  ].join("\n");
}

export function googleCalendarUrl(party: CalendarParty) {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: party.title,
    dates: `${stamp(new Date(party.start_time))}/${stamp(partyEnd(party))}`,
    details: describe(party),
  });
  if (party.location) q.set("location", party.location);
  return `https://calendar.google.com/calendar/render?${q}`;
}

export function outlookCalendarUrl(party: CalendarParty) {
  const q = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: party.title,
    startdt: new Date(party.start_time).toISOString(),
    enddt: partyEnd(party).toISOString(),
    body: describe(party),
  });
  if (party.location) q.set("location", party.location);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${q}`;
}

/** Escapes text for an .ics value (RFC 5545 §3.3.11). */
function text(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/([,;])/g, "\\$1");
}

/** Lines longer than 75 bytes must be folded; continuation lines start with a space. */
function fold(line: string) {
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = Buffer.byteLength(ch);
    if (bytes + size > (out.length ? 74 : 75)) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

/**
 * The .ics file. Times are written in UTC, so every calendar shows the party
 * at the right moment whatever timezone the phone is in. The UID is stable per
 * party: adding it twice updates the entry instead of duplicating it.
 */
export function partyIcs(party: CalendarParty, now: Date = new Date()) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Spuds//Parties//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:party-${party.id}@getspuds.com`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(new Date(party.start_time))}`,
    `DTEND:${stamp(partyEnd(party))}`,
    `SUMMARY:${text(party.title)}`,
    `DESCRIPTION:${text(describe(party))}`,
    ...(party.location ? [`LOCATION:${text(party.location)}`] : []),
    `URL:${party.url}`,
    `STATUS:${party.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** A safe download name: "smash-night.ics". */
export function icsFilename(title: string) {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return `${slug || "party"}.ics`;
}

/**
 * Where a calendar entry says the party is: the venue, then the street
 * address if the viewer may see it, otherwise the public area ("Detroit, MI").
 */
export function calendarLocation(
  venue: string | null | undefined,
  address: string | null | undefined,
  area: string | null | undefined,
) {
  const parts = [venue?.trim(), (address ?? area)?.trim()].filter(Boolean) as string[];
  // A venue typed as its own address shouldn't appear twice.
  const unique = parts.filter((p, i) => parts.indexOf(p) === i);
  return unique.length ? unique.join(", ") : null;
}
