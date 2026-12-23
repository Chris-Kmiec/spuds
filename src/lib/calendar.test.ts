import { describe, expect, it } from "vitest";
import {
  googleCalendarUrl,
  icsFilename,
  outlookCalendarUrl,
  partyEnd,
  partyIcs,
  type CalendarParty,
} from "./calendar";

const party: CalendarParty = {
  id: "abc",
  title: "Smash night; bring snacks, friends",
  start_time: "2027-01-05T00:00:00.000Z",
  end_time: "2027-01-05T03:30:00.000Z",
  location: "Pixel Bar, 123 Main St, Detroit, MI",
  hostName: "Dana",
  url: "https://getspuds.com/events/abc",
};

describe("partyEnd", () => {
  it("uses the end time when there is one", () => {
    expect(partyEnd(party).toISOString()).toBe("2027-01-05T03:30:00.000Z");
  });
  it("pencils in three hours when there isn't", () => {
    expect(partyEnd({ ...party, end_time: null }).toISOString()).toBe("2027-01-05T03:00:00.000Z");
  });
});

describe("partyIcs", () => {
  const ics = partyIcs(party, new Date("2026-12-21T12:00:00Z"));
  it("is a single confirmed event in UTC", () => {
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain("DTSTART:20270105T000000Z");
    expect(ics).toContain("DTEND:20270105T033000Z");
    expect(ics).toContain("DTSTAMP:20261221T120000Z");
    expect(ics).toContain("STATUS:CONFIRMED");
  });
  it("has a stable id per party, so adding twice doesn't duplicate", () => {
    expect(ics).toContain("UID:party-abc@getspuds.com");
  });
  it("escapes commas, semicolons and new lines", () => {
    expect(ics).toContain("SUMMARY:Smash night\\; bring snacks\\, friends");
    expect(ics).toContain("LOCATION:Pixel Bar\\, 123 Main St\\, Detroit\\, MI");
    // (Long lines are folded in the file; unfold before reading.)
    expect(ics.replace(/\r\n /g, "")).toContain(
      "DESCRIPTION:Hosted by Dana on Spuds.\\nWhen you arrive\\, open the link and tap I'm here to see who's there.\\nhttps://getspuds.com/events/abc",
    );
  });
  it("uses CRLF line endings and folds long lines at 75 bytes", () => {
    const long = partyIcs({ ...party, title: "Ł".repeat(120) });
    expect(long.includes("\r\n")).toBe(true);
    expect(long.replace(/\r\n/g, "").includes("\n")).toBe(false);
    for (const line of long.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    // Unfolding gives the title back intact.
    expect(long.replace(/\r\n /g, "")).toContain(`SUMMARY:${"Ł".repeat(120)}`);
  });
  it("leaves the location out when there is none, and marks cancelled parties", () => {
    const bare = partyIcs({ ...party, location: null, cancelled: true });
    expect(bare).not.toContain("LOCATION");
    expect(bare).toContain("STATUS:CANCELLED");
  });
});

describe("calendar links", () => {
  it("builds a Google link", () => {
    const url = new URL(googleCalendarUrl(party));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe(party.title);
    expect(url.searchParams.get("dates")).toBe("20270105T000000Z/20270105T033000Z");
    expect(url.searchParams.get("location")).toBe(party.location);
    expect(url.searchParams.get("details")).toContain("https://getspuds.com/events/abc");
    expect(url.searchParams.get("details")).toContain("tap I'm here");
  });
  it("builds an Outlook link", () => {
    const url = new URL(outlookCalendarUrl(party));
    expect(url.hostname).toBe("outlook.live.com");
    expect(url.searchParams.get("subject")).toBe(party.title);
    expect(url.searchParams.get("startdt")).toBe("2027-01-05T00:00:00.000Z");
    expect(url.searchParams.get("enddt")).toBe("2027-01-05T03:30:00.000Z");
  });
});

describe("icsFilename", () => {
  it("makes a plain file name", () => {
    expect(icsFilename("Smash Night! @ Dana's")).toBe("smash-night-dana-s.ics");
    expect(icsFilename("!!! ???")).toBe("party.ics");
  });
});
