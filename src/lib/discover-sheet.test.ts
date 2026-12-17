import { describe, expect, it } from "vitest";
import {
  PEEK_HEIGHT,
  partiesInView,
  settleSnap,
  snapHeights,
  tapSnap,
} from "./discover-sheet";

describe("snapHeights", () => {
  it("peeks, sits halfway, and stops under the top bar", () => {
    expect(snapHeights(700, 120)).toEqual({ peek: PEEK_HEIGHT, half: 350, full: 580 });
  });
  it("never inverts on a tiny screen", () => {
    const h = snapHeights(200, 150);
    expect(h.peek).toBeLessThanOrEqual(h.half);
    expect(h.half).toBeLessThanOrEqual(h.full);
  });
});

describe("settleSnap", () => {
  const h = snapHeights(700, 120); // 112 / 350 / 580
  it("settles on the nearest snap when released slowly", () => {
    expect(settleSnap(300, 0, h)).toBe("half");
    expect(settleSnap(500, 0, h)).toBe("full");
    expect(settleSnap(180, 0, h)).toBe("peek");
  });
  it("a quick flick carries past the nearest snap", () => {
    expect(settleSnap(380, 1.2, h)).toBe("full"); // flicked up from half
    expect(settleSnap(330, -1.2, h)).toBe("peek"); // flicked down from half
  });
});

describe("tapSnap", () => {
  it("steps up from peek, and back to half from full", () => {
    expect(tapSnap("peek")).toBe("half");
    expect(tapSnap("half")).toBe("full");
    expect(tapSnap("full")).toBe("half");
  });
});

describe("partiesInView", () => {
  const chicago = { id: "chi", latitude: 41.9, longitude: -87.7 };
  const nyc = { id: "nyc", latitude: 40.7, longitude: -74.0 };
  const nowhere = { id: "tba", latitude: null, longitude: null };
  const view = { west: -88, south: 41.6, east: -87.5, north: 42.1 };

  it("keeps parties inside the view, plus ones with no location", () => {
    expect(partiesInView([chicago, nyc, nowhere], view).map((p) => p.id)).toEqual([
      "chi",
      "tba",
    ]);
  });
  it("lists everything before the map reports a view", () => {
    expect(partiesInView([chicago, nyc], null)).toHaveLength(2);
  });
});
