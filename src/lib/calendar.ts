/**
 * Add-to-calendar: an .ics file (Apple Calendar, Outlook, most Android
 * calendars) and a Google Calendar link. Pure, so it's unit-tested.
 */

export type CalendarParty = {
  id: string;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string | null;
  location_name: string | null;
  /** Exact address when the viewer may see it, else the public "City, ST". */
  place: string | null;
};

const HOUR = 60 * 60 * 1000;
const SITE = "https://getspuds.com";

/** 2026-12-19T00:00:00.000Z -> 20261219T000000Z */
function stamp(iso: string) {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function endOf(p: CalendarParty) {
  // No end time: block out three hours, like party mode does.
  return p.end_time ?? new Date(new Date(p.start_time).getTime() + 3 * HOUR).toISOString();
}

function where(p: CalendarParty) {
  return [p.location_name, p.place].filter(Boolean).join(", ");
}

function details(p: CalendarParty) {
  const link = `${SITE}/events/${p.id}`;
  const about = (p.description ?? "").trim();
  return about ? `${about}\n\nParty page and chat: ${link}` : `Party page and chat: ${link}`;
}

/** Escape text for an iCalendar value (RFC 5545 §3.3.11). */
function icsText(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Fold lines longer than 75 octets (RFC 5545 §3.1). */
function fold(line: string) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let curLen = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (curLen + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      curLen = 0;
    }
    cur += ch;
    curLen += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export function partyIcs(p: CalendarParty, now: Date = new Date()) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Spuds//Party//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${p.id}@getspuds.com`,
    `DTSTAMP:${stamp(now.toISOString())}`,
    `DTSTART:${stamp(p.start_time)}`,
    `DTEND:${stamp(endOf(p))}`,
    `SUMMARY:${icsText(p.title)}`,
    `DESCRIPTION:${icsText(details(p))}`,
    ...(where(p) ? [`LOCATION:${icsText(where(p))}`] : []),
    `URL:${SITE}/events/${p.id}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(p.title)} starts in an hour`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function googleCalendarUrl(p: CalendarParty) {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: p.title,
    dates: `${stamp(p.start_time)}/${stamp(endOf(p))}`,
    details: details(p),
  });
  if (where(p)) q.set("location", where(p));
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
