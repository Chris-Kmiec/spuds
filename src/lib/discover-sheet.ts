/**
 * Bottom-sheet and map-area maths for the Discover screen, kept pure so
 * it's unit-tested. Heights are in px, measured from the bottom of the area
 * above the nav bar.
 */

export type Snap = "peek" | "half" | "full";
export type SnapHeights = Record<Snap, number>;

/** Just the handle and the "N parties" header stay visible at peek. */
export const PEEK_HEIGHT = 112;

export function snapHeights(areaHeight: number, topBarHeight: number): SnapHeights {
  const full = Math.max(PEEK_HEIGHT, areaHeight - topBarHeight);
  const half = Math.min(full, Math.max(PEEK_HEIGHT, Math.round(areaHeight * 0.5)));
  return { peek: PEEK_HEIGHT, half, full };
}

/**
 * Where a released drag settles: the snap nearest to where the sheet would
 * coast to, so a quick flick carries past the nearest point.
 * `velocity` is px/ms, positive when moving up (sheet growing).
 */
export function settleSnap(
  height: number,
  velocity: number,
  heights: SnapHeights,
): Snap {
  const projected = height + velocity * 200;
  let best: Snap = "half";
  let bestDistance = Infinity;
  for (const snap of ["peek", "half", "full"] as const) {
    const d = Math.abs(heights[snap] - projected);
    if (d < bestDistance) {
      best = snap;
      bestDistance = d;
    }
  }
  return best;
}

/** A tap on the handle steps the sheet: peek → half → full → half. */
export function tapSnap(current: Snap): Snap {
  return current === "peek" ? "half" : current === "half" ? "full" : "half";
}

export type Bounds = { west: number; south: number; east: number; north: number };

/**
 * Parties the list should show for the map's current view. Parties without
 * a location aren't on the map, so they're always listed. Before the map
 * has reported a view (or with no map at all), everything is listed.
 */
export function partiesInView<
  T extends { latitude: number | null; longitude: number | null },
>(parties: T[], bounds: Bounds | null): T[] {
  if (!bounds) return parties;
  return parties.filter(
    (p) =>
      p.latitude == null ||
      p.longitude == null ||
      (p.latitude >= bounds.south &&
        p.latitude <= bounds.north &&
        p.longitude >= bounds.west &&
        p.longitude <= bounds.east),
  );
}
