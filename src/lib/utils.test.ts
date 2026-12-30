import { describe, expect, it } from "vitest";
import { badgesFor } from "./constants";
import {
  distanceMiles,
  formatEventDate,
  formatEventTime,
  formatPrice,
  initials,
  invitePitch,
  inviterUsername,
  knownTz,
  partyInvitePath,
  partyTimes,
  roughCoordinate,
  safeNext,
  searchTerm,
  timeZoneLabel,
  utcToZonedFields,
  zonedToUtcIso,
} from "./utils";

/**
 * Timezone handling is the easiest thing here to break without noticing:
 * a party must read at its venue's local time for every viewer, and editing
 * one must never silently shift it.
 */
describe("party timezones", () => {
  it("round-trips wall-clock time through UTC", () => {
    const cases = [
      ["2026-08-01", "18:00", "America/Chicago"], // CDT
      ["2026-01-15", "19:30", "America/Chicago"], // CST
      ["2026-08-01", "20:00", "America/New_York"],
      ["2026-08-01", "20:00", "Europe/London"],
      ["2026-08-01", "19:00", "Asia/Tokyo"],
    ] as const;

    for (const [date, time, tz] of cases) {
      const iso = zonedToUtcIso(date, time, tz);
      expect(utcToZonedFields(iso, tz)).toEqual({ date, time });
    }
  });

  it("survives both DST boundaries", () => {
    // Spring forward and fall back in US Central.
    for (const [date, time] of [
      ["2026-03-08", "03:00"],
      ["2026-11-01", "01:30"],
    ] as const) {
      const iso = zonedToUtcIso(date, time, "America/Chicago");
      expect(utcToZonedFields(iso, "America/Chicago")).toEqual({ date, time });
    }
  });

  it("shows the venue's local time regardless of the viewer", () => {
    // 6pm in Chicago stays 6pm for everyone.
    const iso = zonedToUtcIso("2026-08-01", "18:00", "America/Chicago");
    expect(formatEventTime(iso, "America/Chicago")).toBe("6:00 PM");
    expect(formatEventDate(iso, "America/Chicago")).toBe("Sat, Aug 1");
  });

  it("labels the zone so remote viewers aren't misled", () => {
    const summer = zonedToUtcIso("2026-08-01", "18:00", "America/Chicago");
    const winter = zonedToUtcIso("2026-01-15", "18:00", "America/Chicago");
    expect(timeZoneLabel(summer, "America/Chicago")).toBe("CDT");
    expect(timeZoneLabel(winter, "America/Chicago")).toBe("CST");
  });

  it("defaults to Detroit when a party has no timezone", () => {
    const iso = zonedToUtcIso("2026-08-01", "18:00", "America/Detroit");
    expect(formatEventTime(iso)).toBe("6:00 PM");
  });

  it("returns empty fields for a missing end time", () => {
    expect(utcToZonedFields(null, "America/Chicago")).toEqual({
      date: "",
      time: "",
    });
  });
});

describe("formatPrice", () => {
  it("says Free rather than $0 so browsing doesn't lead with cost", () => {
    expect(formatPrice(0)).toBe("Free");
  });

  it("drops cents", () => {
    expect(formatPrice(15)).toBe("$15");
    expect(formatPrice(5.4)).toBe("$5");
  });
});

describe("distanceMiles", () => {
  it("measures a known Chicago hop", () => {
    // Logan Square -> Uptown is roughly 5 miles.
    const d = distanceMiles(41.923, -87.7099, 41.9665, -87.6533);
    expect(d).toBeGreaterThan(3);
    expect(d).toBeLessThan(6);
  });

  it("is zero for the same point", () => {
    expect(distanceMiles(41.9, -87.6, 41.9, -87.6)).toBeCloseTo(0);
  });
});

describe("reputation badges", () => {
  it("gives nothing to a brand-new player", () => {
    expect(badgesFor({ eventsHosted: 0, eventsAttended: 0 })).toEqual([]);
  });

  it("unlocks First Host on the first party", () => {
    const labels = badgesFor({ eventsHosted: 1, eventsAttended: 0 }).map(
      (b) => b.label
    );
    expect(labels).toContain("First Host");
  });

  it("stacks as a host grows", () => {
    const labels = badgesFor({ eventsHosted: 10, eventsAttended: 5 }).map(
      (b) => b.label
    );
    expect(labels).toEqual([
      "First Host",
      "Community Builder",
      "Tournament Organizer",
      "Regular Player",
    ]);
  });
});

describe("initials", () => {
  it("uses at most two letters", () => {
    expect(initials("Pete Alvarez")).toBe("PA");
    expect(initials("Dana")).toBe("D");
    expect(initials("a b c d")).toBe("AB");
  });
});

describe("safeNext", () => {
  it("allows same-site paths", () => {
    expect(safeNext("/events/abc")).toBe("/events/abc");
    expect(safeNext("/discover?view=map")).toBe("/discover?view=map");
  });

  it("blocks open redirects", () => {
    for (const bad of [
      "https://evil.com",
      "//evil.com",
      "/\\evil.com",
      "/\t/evil.com",
      "@evil.com",
      "javascript:alert(1)",
    ]) {
      expect(safeNext(bad), bad).toBe("/discover");
    }
  });

  it("falls back when missing", () => {
    expect(safeNext(null)).toBe("/discover");
    expect(safeNext("", "/onboarding")).toBe("/onboarding");
  });
});

describe("invitePitch", () => {
  const party = {
    title: "Smash Night",
    // 6 PM in Chicago (CDT) on Thu, Oct 8 2026.
    start_time: "2026-10-08T23:00:00Z",
    timezone: "America/Chicago",
    location_name: "Logan Arcade",
    area: "Chicago, IL",
    capacity: 32,
    going: 4,
  };

  it("reads like a host wrote it, in the venue's time", () => {
    expect(invitePitch(party)).toBe(
      "Hosting Smash Night at Logan Arcade. Thu, Oct 8 at 6:00 PM CDT. 28 spots open, come through!"
    );
  });

  it("reads like a friend wrote it when a guest shares", () => {
    expect(invitePitch(party, "guest")).toBe(
      "I'm going to Smash Night at Logan Arcade. Thu, Oct 8 at 6:00 PM CDT. 28 spots open, come with me!"
    );
  });

  it("names the city, never the street, when there's no venue name", () => {
    const pitch = invitePitch({ ...party, location_name: null });
    expect(pitch).toContain("at Chicago, IL.");
    expect(pitch).not.toContain("Fullerton");
  });

  it("matches the urgency to the spots left", () => {
    expect(invitePitch({ ...party, going: 31 })).toContain("1 spot left");
    expect(invitePitch({ ...party, going: 32 })).toContain("waitlist is open");
  });
});

describe("invite links", () => {
  it("carries the sharer's username", () => {
    expect(partyInvitePath("abc", "dana")).toBe("/events/abc?from=dana");
    expect(partyInvitePath("abc", null)).toBe("/events/abc");
  });

  it("only trusts well-formed usernames", () => {
    expect(inviterUsername("dana_99")).toBe("dana_99");
    expect(inviterUsername(["dana", "x"])).toBe("dana");
    expect(inviterUsername(undefined)).toBeNull();
    expect(inviterUsername("Dana")).toBeNull();
    expect(inviterUsername("a<b>")).toBeNull();
    expect(inviterUsername("x".repeat(30))).toBeNull();
  });
});

describe("searchTerm", () => {
  it("keeps ordinary searches as they are", () => {
    expect(searchTerm("mario kart")).toBe("mario kart");
    expect(searchTerm("  Smash  Bros. Ultimate ")).toBe("Smash Bros. Ultimate");
    expect(searchTerm("Pokémon & D&D night #3")).toBe("Pokémon & D&D night #3");
  });
  it("drops characters that mean something in a filter", () => {
    expect(searchTerm("Catan, anyone?")).toBe("Catan anyone?");
    expect(searchTerm("x),status.eq.draft,(title.ilike.%")).toBe("x status.eq.draft title.ilike.");
    expect(searchTerm("100% (free)*")).toBe("100 free");
  });
  it("copes with nothing and with far too much", () => {
    expect(searchTerm(undefined)).toBe("");
    expect(searchTerm("   ")).toBe("");
    expect(searchTerm("a".repeat(500))).toHaveLength(60);
  });
});

describe("when a party starts and ends", () => {
  const TZ = "America/Detroit";
  const hours = (t: { startIso: string; endIso: string | null }) =>
    (Date.parse(t.endIso!) - Date.parse(t.startIso)) / 3_600_000;

  it("an end earlier than the start is the next day", () => {
    const late = partyTimes("2027-01-15", "20:00", "01:00", TZ);
    expect(late.endsNextDay).toBe(true);
    expect(hours(late)).toBe(5);
    expect(hours(partyTimes("2027-12-31", "21:00", "00:00", TZ))).toBe(3);
  });

  it("an end later the same day stays on that day", () => {
    const t = partyTimes("2027-01-15", "19:00", "22:30", TZ);
    expect(t.endsNextDay).toBe(false);
    expect(hours(t)).toBe(3.5);
  });

  it("follows the clock change on the night it happens", () => {
    // 2027-03-14 02:00 becomes 03:00 in Detroit, so the night is an hour short.
    expect(hours(partyTimes("2027-03-13", "20:00", "04:00", TZ))).toBe(7);
  });

  it("the end is optional, and nothing is worked out without a date", () => {
    expect(partyTimes("2027-01-15", "20:00", "", TZ).endIso).toBeNull();
    expect(partyTimes("", "20:00", "01:00", TZ)).toEqual({ startIso: "", endIso: null, endsNextDay: false });
  });

  it("opening and saving the edit form leaves a late party alone", () => {
    const saved = partyTimes("2027-01-15", "20:00", "01:00", TZ);
    const start = utcToZonedFields(saved.startIso, TZ);
    const end = utcToZonedFields(saved.endIso, TZ);
    expect(partyTimes(start.date, start.time, end.time, TZ)).toEqual(saved);
  });
});

describe("a timezone this machine doesn't know", () => {
  it("falls back instead of throwing", () => {
    expect(knownTz("Mars/Olympus")).toBe("America/Detroit");
    expect(knownTz("")).toBe("America/Detroit");
    expect(knownTz("Europe/London")).toBe("Europe/London");
    const iso = "2027-01-15T01:00:00Z";
    expect(formatEventDate(iso, "Mars/Olympus")).toBe(formatEventDate(iso, "America/Detroit"));
    expect(formatEventTime(iso, "Mars/Olympus")).toBe("8:00 PM");
    expect(timeZoneLabel(iso, "Mars/Olympus")).toBe("EST");
  });
});

it("a member's location is kept to about a kilometre", () => {
  expect(roughCoordinate(42.331429)).toBe(42.33);
  expect(roughCoordinate(-83.045753)).toBe(-83.05);
});
