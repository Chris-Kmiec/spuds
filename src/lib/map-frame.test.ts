import { describe, expect, it } from "vitest";
import { framePlan, locatedPins, pinsKey } from "./map-frame";

// Detroit, with parties downtown, in Midtown and out in Ann Arbor.
const HOME = { lat: 42.3314, lng: -83.0458 };
const downtown = { id: "downtown", latitude: 42.3314, longitude: -83.0458 };
const midtown = { id: "midtown", latitude: 42.3564, longitude: -83.0666 };
const dearborn = { id: "dearborn", latitude: 42.3223, longitude: -83.1763 }; // ~7 miles
const annArbor = { id: "a2", latitude: 42.2808, longitude: -83.743 }; // ~36 miles
const chicago = { id: "chi", latitude: 41.8781, longitude: -87.6298 };

describe("framePlan", () => {
  it("stays put with no pins and no location", () => {
    expect(framePlan([], null)).toEqual({ kind: "stay" });
  });

  it("sits on the one party when the viewer's location is unknown", () => {
    expect(framePlan([midtown], null)).toEqual({
      kind: "one",
      center: [midtown.longitude, midtown.latitude],
      zoom: 13,
    });
  });

  it("frames every pin when the viewer's location is unknown", () => {
    const plan = framePlan([downtown, midtown, annArbor], null);
    expect(plan).toEqual({
      kind: "fit",
      southWest: [annArbor.longitude, annArbor.latitude],
      northEast: [downtown.longitude, midtown.latitude],
    });
  });

  it("frames the viewer and their neighbourhood, not the whole city", () => {
    const plan = framePlan([downtown, midtown, annArbor], HOME);
    // Ann Arbor is 35 miles out: it stays on the map but out of the frame.
    expect(plan).toEqual({
      kind: "fit",
      southWest: [midtown.longitude, HOME.lat],
      northEast: [HOME.lng, midtown.latitude],
    });
  });

  it("frames the viewer with the nearest party when none is close", () => {
    expect(framePlan([dearborn], HOME)).toEqual({
      kind: "fit",
      southWest: [dearborn.longitude, dearborn.latitude],
      northEast: [HOME.lng, HOME.lat],
    });
  });

  it("stays on the viewer's town, empty, when nothing is near", () => {
    expect(framePlan([chicago], HOME)).toEqual({
      kind: "town",
      center: [HOME.lng, HOME.lat],
      zoom: 11,
    });
    expect(framePlan([], HOME)).toEqual({
      kind: "town",
      center: [HOME.lng, HOME.lat],
      zoom: 11,
    });
  });
});

describe("pins key", () => {
  it("drops pins without a position", () => {
    expect(
      locatedPins([downtown, { id: "x", latitude: null, longitude: null }]).map((p) => p.id)
    ).toEqual(["downtown"]);
  });

  it("ignores order and anything but position", () => {
    const a = pinsKey([downtown, midtown]);
    const b = pinsKey([
      { ...midtown, label: "Live", live: true } as typeof midtown,
      { ...downtown, going: 4 } as typeof downtown,
    ]);
    expect(a).toBe(b);
  });

  it("changes when a pin is added, removed or moved", () => {
    const base = pinsKey([downtown, midtown]);
    expect(pinsKey([downtown])).not.toBe(base);
    expect(pinsKey([downtown, midtown, annArbor])).not.toBe(base);
    expect(pinsKey([downtown, { ...midtown, latitude: 42.36 }])).not.toBe(base);
  });
});
