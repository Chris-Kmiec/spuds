import { neighbourhoodIds } from "./map-pins";

/**
 * Where the Discover map's camera should go for a set of pins and (maybe)
 * the viewer's own location. Pure, so the choice is unit tested and the
 * map component only has to carry it out. See docs/design/live-map.md.
 */

export type LngLat = [lng: number, lat: number];

export type Located = {
  id: string;
  latitude: number;
  longitude: number;
};

export type Frame =
  /** nothing to frame: stay where the map is */
  | { kind: "stay" }
  /** the viewer's town, empty, so "host the first one" makes sense */
  | { kind: "town"; center: LngLat; zoom: number }
  /** the one party there is, close up */
  | { kind: "one"; center: LngLat; zoom: number }
  /** several points (the viewer and their neighbourhood, or every pin) */
  | { kind: "fit"; southWest: LngLat; northEast: LngLat };

/** The pins with a position on the map. */
export function locatedPins<T extends { latitude: number | null; longitude: number | null }>(
  parties: T[]
): (T & Located)[] {
  return parties.filter(
    (p): p is T & Located => p.latitude != null && p.longitude != null
  );
}

function box(points: LngLat[]): { southWest: LngLat; northEast: LngLat } {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [lng, lat] of points) {
    if (lng < w) w = lng;
    if (lng > e) e = lng;
    if (lat < s) s = lat;
    if (lat > n) n = lat;
  }
  return { southWest: [w, s], northEast: [e, n] };
}

/**
 * Open on the viewer's neighbourhood (them + parties within ~3 miles, or
 * the nearest one) rather than the whole city, so what's close sits apart
 * instead of folding into one big group. Without a location, frame every
 * pin, or sit on the single one.
 */
export function framePlan(
  located: Located[],
  home: { lat: number; lng: number } | null
): Frame {
  if (home) {
    const near = new Set(
      neighbourhoodIds(located, { latitude: home.lat, longitude: home.lng })
    );
    if (near.size === 0) return { kind: "town", center: [home.lng, home.lat], zoom: 11 };
    const points: LngLat[] = [[home.lng, home.lat]];
    for (const p of located) if (near.has(p.id)) points.push([p.longitude, p.latitude]);
    return { kind: "fit", ...box(points) };
  }
  if (located.length === 0) return { kind: "stay" };
  if (located.length === 1) {
    return { kind: "one", center: [located[0].longitude, located[0].latitude], zoom: 13 };
  }
  return { kind: "fit", ...box(located.map((p) => [p.longitude, p.latitude])) };
}

/**
 * A key that changes only when the set of pins or where they sit changes,
 * so the camera re-frames for new parties but not for a relabelled pin.
 */
export function pinsKey(located: Located[]) {
  return located
    .map((p) => `${p.id}@${p.longitude},${p.latitude}`)
    .sort()
    .join("|");
}
