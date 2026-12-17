import { describe, expect, it } from "vitest";
import { directionsUrl, isLiveNow, isPartyModeOpen, livePhase, notEndedFilter } from "./live";

const start = "2026-12-19T00:00:00Z";
const end = "2026-12-19T03:00:00Z";
const at = (iso: string) => new Date(iso);

describe("party mode timing", () => {
  it("is live only between start and end", () => {
    expect(isLiveNow(start, end, at("2026-12-18T23:59:00Z"))).toBe(false);
    expect(isLiveNow(start, end, at("2026-12-19T01:00:00Z"))).toBe(true);
    expect(isLiveNow(start, end, at("2026-12-19T03:01:00Z"))).toBe(false);
  });

  it("opens an hour early and closes two hours after the end", () => {
    expect(isPartyModeOpen(start, end, at("2026-12-18T22:59:00Z"))).toBe(false);
    expect(isPartyModeOpen(start, end, at("2026-12-18T23:00:00Z"))).toBe(true);
    expect(isPartyModeOpen(start, end, at("2026-12-19T05:00:00Z"))).toBe(true);
    expect(isPartyModeOpen(start, end, at("2026-12-19T05:01:00Z"))).toBe(false);
  });

  it("treats a party with no end as three hours long", () => {
    expect(isLiveNow(start, null, at("2026-12-19T02:59:00Z"))).toBe(true);
    expect(isLiveNow(start, null, at("2026-12-19T03:01:00Z"))).toBe(false);
  });

  it("says where the evening is", () => {
    expect(livePhase(start, end, at("2026-12-18T23:25:00Z")).label).toBe("Starts in 35 min");
    expect(livePhase(start, end, at("2026-12-18T23:00:00Z")).label).toBe("Starts in about an hour");
    expect(livePhase(start, end, at("2026-12-19T01:00:00Z")).phase).toBe("live");
    expect(livePhase(start, end, at("2026-12-19T04:00:00Z")).phase).toBe("wrapped");
  });

  it("builds a directions link", () => {
    expect(directionsUrl("2410 W Fullerton Ave, Chicago, IL")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=2410%20W%20Fullerton%20Ave%2C%20Chicago%2C%20IL"
    );
  });
});

describe("notEndedFilter", () => {
  it("keeps parties until they end", () => {
    expect(notEndedFilter(new Date("2026-12-19T03:00:00Z"))).toBe(
      "end_time.gte.2026-12-19T03:00:00.000Z,and(end_time.is.null,start_time.gte.2026-12-19T00:00:00.000Z)"
    );
  });
});
