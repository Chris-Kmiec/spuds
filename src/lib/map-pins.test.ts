import { describe, expect, it } from "vitest";
import {
  DEFAULT_PARTY_HOURS,
  earliestLiveStart,
  fullness,
  isLive,
  nearbySummary,
  pinLabel,
  pulsingIds,
  type PinParty,
  yourGame,
} from "./map-pins";

const TZ = "America/Chicago";
// Fri 2026-12-18 18:00 in Chicago (UTC-6)
const NOW = Date.parse("2026-12-19T00:00:00Z");
const h = (n: number) => new Date(NOW + n * 3600_000).toISOString();
const party = (o: Partial<PinParty> & { id: string }): PinParty => ({
  start_time: h(1),
  end_time: null,
  timezone: TZ,
  capacity: 10,
  going: 2,
  latitude: 41.88,
  longitude: -87.63,
  ...o,
});

describe("earliestLiveStart", () => {
  it("is a day plus the default party length before now, so a live party is never cut off", () => {
    const bound = Date.parse(earliestLiveStart(NOW));
    expect(bound).toBe(NOW - (24 + DEFAULT_PARTY_HOURS) * 3600_000);
    // A party with no end time is live for DEFAULT_PARTY_HOURS after it starts.
    expect(isLive(party({ id: "a", start_time: h(-DEFAULT_PARTY_HOURS + 0.1) }), NOW)).toBe(true);
    expect(Date.parse(h(-DEFAULT_PARTY_HOURS + 0.1))).toBeGreaterThan(bound);
    // One that started before the bound can't still be on.
    expect(isLive(party({ id: "b", start_time: h(-30), end_time: h(-20) }), NOW)).toBe(false);
  });
});

describe("pin states", () => {
  it("is live between start and end, 4 hours when there's no end", () => {
    expect(isLive(party({ id: "a", start_time: h(-1) }), NOW)).toBe(true);
    expect(isLive(party({ id: "a", start_time: h(-5) }), NOW)).toBe(false);
    expect(isLive(party({ id: "a", start_time: h(-5), end_time: h(1) }), NOW)).toBe(true);
  });

  it("labels by how soon, in the party's timezone", () => {
    expect(pinLabel(party({ id: "a", start_time: h(-1) }), NOW)).toBe("Live");
    expect(pinLabel(party({ id: "a", start_time: h(2) }), NOW)).toBe("8 PM");
    expect(pinLabel(party({ id: "a", start_time: h(19) }), NOW)).toBe("Tomorrow");
    expect(pinLabel(party({ id: "a", start_time: h(24 * 3) }), NOW)).toBe("Mon");
    expect(pinLabel(party({ id: "a", start_time: h(24 * 10) }), NOW)).toBeNull();
  });

  it("flags almost full and full", () => {
    expect(fullness({ going: 7, capacity: 10 })).toBeNull();
    expect(fullness({ going: 8, capacity: 10 })).toBe("almost");
    expect(fullness({ going: 10, capacity: 10 })).toBe("full");
  });
});

describe("pulsing pins", () => {
  it("pulses at most three happening parties, nearest first", () => {
    const me = { latitude: 41.88, longitude: -87.63 };
    const ps = [
      party({ id: "far", start_time: h(-1), latitude: 42.2 }),
      party({ id: "near", start_time: h(1) }),
      party({ id: "mid", start_time: h(1.5), latitude: 41.95 }),
      party({ id: "later", start_time: h(5) }),
      party({ id: "mid2", start_time: h(0.5), latitude: 42.0 }),
    ];
    expect(pulsingIds(ps, me, NOW)).toEqual(["near", "mid", "mid2"]);
  });
});

describe("nearby summary", () => {
  const me = { latitude: 41.88, longitude: -87.63 };

  it("counts tonight's parties near you and points at a live one", () => {
    const s = nearbySummary(
      [
        party({ id: "live", start_time: h(-1), latitude: 41.9 }),
        party({ id: "tonight", start_time: h(3) }),
        party({ id: "tomorrow", start_time: h(20) }),
        party({ id: "far", start_time: h(2), latitude: 43.5 }),
      ],
      me,
      NOW
    );
    expect(s).toEqual({ kind: "tonight", count: 2, live: 1, targetId: "live" });
  });

  it("falls back to the next party near you", () => {
    const s = nearbySummary(
      [party({ id: "sat", start_time: h(24 + 19) }), party({ id: "later", start_time: h(24 * 5) })], // Sun 1 PM
      me,
      NOW
    );
    expect(s).toEqual({ kind: "next", when: "Sun 1 PM", targetId: "sat" });
  });

  it("is empty when nothing is near", () => {
    expect(nearbySummary([party({ id: "far", latitude: 45 })], me, NOW)).toBeNull();
  });
});

describe("map pill", () => {
  it("labels only live, today and tomorrow", async () => {
    const { mapPill } = await import("./map-pins");
    expect(mapPill(party({ id: "a", start_time: h(-1) }), NOW)).toBe("Live");
    expect(mapPill(party({ id: "a", start_time: h(2) }), NOW)).toBe("8 PM");
    expect(mapPill(party({ id: "a", start_time: h(19) }), NOW)).toBe("Tomorrow");
    expect(mapPill(party({ id: "a", start_time: h(24 * 3) }), NOW)).toBeNull();
  });
});

describe("grouping overlapping pins", () => {
  it("groups pins within the radius around the first (most important) one", async () => {
    const { groupOverlapping } = await import("./map-pins");
    const pts = [
      { id: "live", x: 100, y: 100 },
      { id: "close", x: 120, y: 110 },
      { id: "far", x: 300, y: 300 },
      { id: "farClose", x: 310, y: 290 },
      { id: "alone", x: 100, y: 400 },
    ];
    expect(groupOverlapping(pts)).toEqual([
      ["live", "close"],
      ["far", "farClose"],
      ["alone"],
    ]);
  });

  it("never groups the kept (selected) pin", async () => {
    const { groupOverlapping } = await import("./map-pins");
    const pts = [
      { id: "a", x: 100, y: 100 },
      { id: "sel", x: 110, y: 100 },
      { id: "b", x: 105, y: 105 },
    ];
    expect(groupOverlapping(pts, 44, new Set(["sel"]))).toEqual([["a", "b"], ["sel"]]);
  });
});

describe("neighbourhood framing", () => {
  const me = { latitude: 41.88, longitude: -87.63 };
  it("frames parties within 3 miles, nearest first", async () => {
    const { neighbourhoodIds } = await import("./map-pins");
    const ps = [
      { id: "far", latitude: 42.1, longitude: -87.63 },
      { id: "near", latitude: 41.885, longitude: -87.63 },
      { id: "mid", latitude: 41.91, longitude: -87.63 },
    ];
    expect(neighbourhoodIds(ps, me)).toEqual(["near", "mid"]);
  });
  it("falls back to the single nearest party", async () => {
    const { neighbourhoodIds } = await import("./map-pins");
    const ps = [
      { id: "far", latitude: 42.3, longitude: -87.63 },
      { id: "less far", latitude: 42.1, longitude: -87.63 },
    ];
    expect(neighbourhoodIds(ps, me)).toEqual(["less far"]);
  });
  it("frames nothing when the nearest party is beyond 25 miles", async () => {
    const { neighbourhoodIds } = await import("./map-pins");
    const ps = [{ id: "other state", latitude: 39.74, longitude: -104.99 }];
    expect(neighbourhoodIds(ps, me)).toEqual([]);
  });
});

describe("yourGame", () => {
  it("finds a game the viewer plays among the party's games", () => {
    expect(yourGame(["Catan", "Mario Kart 8 Deluxe"], ["Mario Kart 8 Deluxe", "Halo"])).toBe(
      "Mario Kart 8 Deluxe"
    );
  });
  it("ignores case and stray spaces, and returns the party's spelling", () => {
    expect(yourGame(["  mario kart  8 deluxe "], ["Mario Kart 8 Deluxe"])).toBe("mario kart  8 deluxe");
  });
  it("returns the first match when several games overlap", () => {
    expect(yourGame(["Catan", "Halo"], ["Halo", "Catan"])).toBe("Catan");
  });
  it("is null with no overlap, no games, or no gaming profile", () => {
    expect(yourGame(["Catan"], ["Halo"])).toBeNull();
    expect(yourGame([], ["Halo"])).toBeNull();
    expect(yourGame(["Catan"], [])).toBeNull();
    expect(yourGame(null, undefined)).toBeNull();
    expect(yourGame(["", " "], ["", " "])).toBeNull();
  });
});
