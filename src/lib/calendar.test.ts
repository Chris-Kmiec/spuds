import { describe, expect, it } from "vitest";
import { googleCalendarUrl, partyIcs } from "./calendar";

const party = {
  id: "e1",
  title: "Smash Night; bring controllers, snacks",
  description: "Bracket at 8.\nAll welcome.",
  start_time: "2026-12-19T00:00:00Z",
  end_time: "2026-12-19T04:00:00Z",
  location_name: "Logan Arcade",
  place: "2410 W Fullerton Ave, Chicago, IL",
};

describe("partyIcs", () => {
  const ics = partyIcs(party, new Date("2026-12-17T12:00:00Z"));

  it("has the times in UTC and a stable id", () => {
    expect(ics).toContain("DTSTART:20261219T000000Z\r\n");
    expect(ics).toContain("DTEND:20261219T040000Z\r\n");
    expect(ics).toContain("UID:e1@getspuds.com\r\n");
  });

  it("escapes commas, semicolons and newlines", () => {
    expect(ics).toContain("SUMMARY:Smash Night\\; bring controllers\\, snacks\r\n");
    expect(ics).toContain("Bracket at 8.\\nAll welcome.");
  });

  it("keeps every line within 75 octets", () => {
    for (const line of ics.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });

  it("blocks three hours when there's no end time", () => {
    expect(partyIcs({ ...party, end_time: null })).toContain("DTEND:20261219T030000Z");
  });

  it("leaves the location out when there is none", () => {
    expect(partyIcs({ ...party, location_name: null, place: null })).not.toContain("LOCATION:");
  });
});

describe("googleCalendarUrl", () => {
  it("prefills title, times and place", () => {
    const url = new URL(googleCalendarUrl(party));
    expect(url.searchParams.get("dates")).toBe("20261219T000000Z/20261219T040000Z");
    expect(url.searchParams.get("text")).toBe(party.title);
    expect(url.searchParams.get("location")).toBe("Logan Arcade, 2410 W Fullerton Ave, Chicago, IL");
  });
});
