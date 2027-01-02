"use client";

import "mapbox-gl/dist/mapbox-gl.css";
import type { Bounds } from "@/lib/discover-sheet";
import { framePlan, locatedPins, pinsKey, type Located } from "@/lib/map-frame";
import { groupOverlapping } from "@/lib/map-pins";
import { partyIconSvg } from "@/lib/party-icons";
import { cn } from "@/lib/utils";
import mapboxgl from "mapbox-gl";
import { useEffect, useMemo, useRef, useState } from "react";

export type MapParty = {
  id: string;
  title: string;
  latitude: number | null;
  longitude: number | null;
  event_type: string;
  /** pill under the pin: "Live", "8 PM", "Tomorrow", "Sat" (lib/map-pins) */
  label?: string | null;
  /** going count; shown as a bubble on the pin when above zero */
  going?: number;
  fullness?: "almost" | "full" | null;
  live?: boolean;
  /** the soft "something's happening" ring (at most three pins) */
  pulse?: boolean;
  /** a game from the viewer's own profile that this party features */
  yourGame?: string | null;
};

const INTRO_KEY = "spuds-map-intro";

/**
 * Spuds' own map colours, applied on top of Mapbox's light/dark styles when
 * they load (no Studio style to maintain): cream or soil land to match the
 * app, a hint of colour in water and parks, quieter labels, and shop/POI
 * labels hidden so the party pins carry the colour.
 */
const MAP_COLOURS = {
  light: {
    land: "#fffbf2", // cream-50
    park: "#ecf2df",
    water: "#d5e5ec",
    building: "#f6ecd9",
    road: "#ffffff",
    label: "#7a6f66",
    halo: "#fffbf2",
  },
  dark: {
    land: "#141012", // dark cream-50
    park: "#18231a",
    water: "#162430",
    building: "#211b1d",
    road: "#2d2528",
    label: "#a99fa3",
    halo: "#141012",
  },
};
const HIDDEN_LAYERS = ["poi-label"];

function warmUp(map: mapboxgl.Map, dark: boolean) {
  const c = dark ? MAP_COLOURS.dark : MAP_COLOURS.light;
  const paint = (id: string, prop: string, value: string) => {
    if (!map.getLayer(id)) return;
    try {
      // property names vary by layer type; Mapbox's types want literals
      (map as unknown as {
        setPaintProperty: (layer: string, prop: string, value: string) => void;
      }).setPaintProperty(id, prop, value);
    } catch {
      // a renamed layer or property: keep Mapbox's colour
    }
  };
  paint("land", "background-color", c.land);
  paint("landuse", "fill-color", c.park);
  paint("national-park", "fill-color", c.park);
  paint("water", "fill-color", c.water);
  paint("waterway", "line-color", c.water);
  paint("building", "fill-color", c.building);
  paint("road-simple", "line-color", c.road);
  for (const layer of map.getStyle()?.layers ?? []) {
    if (HIDDEN_LAYERS.includes(layer.id)) {
      map.setLayoutProperty(layer.id, "visibility", "none");
    } else if (layer.type === "symbol" && layer.id.endsWith("-label")) {
      paint(layer.id, "text-color", c.label);
      paint(layer.id, "text-halo-color", c.halo);
    }
  }
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The small heart on a pin for a party featuring one of the viewer's games. */
function yourGameBadge() {
  const badge = document.createElement("span");
  badge.className = "spuds-yours";
  badge.setAttribute("aria-hidden", "true");
  badge.innerHTML =
    '<svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
  return badge;
}

function pinAriaLabel(p: MapParty) {
  return [
    p.title,
    p.live ? "happening now" : p.label,
    p.going ? `${p.going} going` : null,
    p.fullness === "full" ? "full, waitlist open" : p.fullness === "almost" ? "almost full" : null,
    p.yourGame ? `you play ${p.yourGame}` : null,
  ]
    .filter(Boolean)
    .join(", ");
}

type Pin = MapParty & Located;
type PinMarker = { marker: mapboxgl.Marker; el: HTMLButtonElement };

/**
 * Draws (or redraws, in place) what a pin says: the icon, the pulse ring,
 * the going bubble, the "your game" heart and the time pill. Redrawing in
 * place is what lets a pin change from "8 PM" to "Live" without being
 * removed and dropped in again.
 */
function drawPin(
  el: HTMLButtonElement,
  p: Pin,
  opts: { arriving: boolean; delayMs: number; phaseS: number }
) {
  el.setAttribute("aria-label", pinAriaLabel(p));
  el.classList.toggle("is-live", !!p.live);
  el.replaceChildren();

  if (p.pulse) {
    const ring = document.createElement("span");
    ring.className = "spuds-pulse";
    ring.style.setProperty("--phase", `${opts.phaseS}s`);
    ring.setAttribute("aria-hidden", "true");
    el.appendChild(ring);
  }

  const dot = document.createElement("span");
  dot.className = cn("spuds-marker", opts.arriving && "is-arriving");
  dot.style.setProperty("--delay", `${opts.delayMs}ms`);
  dot.innerHTML = partyIconSvg(p.event_type);
  el.appendChild(dot);

  if (p.going) {
    const bubble = document.createElement("span");
    bubble.className = cn(
      "spuds-going",
      p.fullness === "full" && "is-full",
      p.fullness === "almost" && "is-almost"
    );
    bubble.textContent = p.fullness === "full" ? "Full" : String(p.going);
    bubble.setAttribute("aria-hidden", "true");
    el.appendChild(bubble);
  }

  if (p.yourGame) el.appendChild(yourGameBadge());

  if (p.label) {
    const pill = document.createElement("span");
    pill.className = "spuds-pill";
    pill.textContent = p.label;
    pill.setAttribute("aria-hidden", "true");
    el.appendChild(pill);
  }
}

/**
 * Full-bleed party map for Discover. Controlled: the screen owns which pin
 * is selected, and hears about the visible area so its list can follow it.
 * `bottomInset` is how much of the map the bottom sheet covers, so pins
 * are framed in the part you can actually see.
 *
 * The Mapbox map is built once per mount (it costs two workers, a style, a
 * shader compile and most of this screen's CPU). Pins, the camera and the
 * "you" dot are then kept in step with the props by their own effects, so a
 * relabelled pin, the clock ticking, your location arriving or a new area
 * never tear the map down.
 */
export function PartiesMap({
  parties,
  center,
  home = null,
  showAllSignal = 0,
  token,
  selectedId,
  onSelect,
  onViewChange,
  highlightedId = null,
  onHover,
  bottomInset = 0,
  className,
}: {
  parties: MapParty[];
  center: { lat: number; lng: number };
  /** the viewer's own location: the map opens on their neighbourhood */
  home?: { lat: number; lng: number } | null;
  /** change this number to zoom out to every party */
  showAllSignal?: number;
  token: string | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onViewChange?: (bounds: Bounds) => void;
  /** Pin to light up, e.g. while its card is hovered in the list. */
  highlightedId?: string | null;
  /** Hovering a pin (mouse only); null when the pointer leaves it. */
  onHover?: (id: string | null) => void;
  bottomInset?: number;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  // The live map, as state so the effects below run once it exists.
  const [map, setMap] = useState<mapboxgl.Map | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const loadedRef = useRef(false);
  // what the camera should do once the map has drawn (the first-visit glide)
  const onLoadRef = useRef<(() => void) | null>(null);
  const markersRef = useRef<Map<string, PinMarker>>(new Map());
  // party id -> the group marker it's folded into, when pins overlap
  const clusterOfRef = useRef<Map<string, HTMLElement>>(new Map());
  const reclusterRef = useRef<(() => void) | null>(null);
  // the pins as the grouping sees them: most urgent first
  const pinsRef = useRef<{ ordered: Pin[]; byId: Map<string, Pin> }>({
    ordered: [],
    byId: new Map(),
  });
  // has the camera been placed yet? (first placement is a jump, later ones glide)
  const framedRef = useRef(false);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const highlightedRef = useRef(highlightedId);
  highlightedRef.current = highlightedId;

  // Latest props without rebuilding anything on every render.
  const onSelectRef = useRef(onSelect);
  const onViewChangeRef = useRef(onViewChange);
  const onHoverRef = useRef(onHover);
  onHoverRef.current = onHover;
  const insetRef = useRef(bottomInset);
  onSelectRef.current = onSelect;
  onViewChangeRef.current = onViewChange;
  insetRef.current = bottomInset;
  const centerRef = useRef(center);
  centerRef.current = center;
  const partiesRef = useRef(parties);
  partiesRef.current = parties;

  const located = useMemo(() => locatedPins(parties), [parties]);
  // changes only when a pin is added, removed or moved: not on a relabel
  const placement = useMemo(() => pinsKey(located), [located]);

  // ---- 1. the map itself: once per mount ----
  useEffect(() => {
    if (!token || !containerRef.current) return;
    mapboxgl.accessToken = token;

    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const animatePins = !reducedMotion();
    const start = centerRef.current;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: dark
        ? "mapbox://styles/mapbox/dark-v11"
        : "mapbox://styles/mapbox/light-v11",
      center: [start.lng, start.lat],
      zoom: 11,
      attributionControl: false,
    });
    mapRef.current = map;
    map.on("style.load", () => warmUp(map, dark));

    const report = () => {
      const b = map.getBounds();
      if (!b) return;
      // getBounds() is the padded box the map was just fitted to, so the
      // framed pins sit exactly on its edge and rounding can drop them
      // ("0 parties in this area" with pins on screen). Add a small margin.
      const dLng = (b.getEast() - b.getWest()) * 0.05;
      const dLat = (b.getNorth() - b.getSouth()) * 0.05;
      onViewChangeRef.current?.({
        west: b.getWest() - dLng,
        south: b.getSouth() - dLat,
        east: b.getEast() + dLng,
        north: b.getNorth() + dLat,
      });
    };

    // Tapping empty map clears the selection.
    map.on("click", () => onSelectRef.current(null));

    // ---- grouping overlapping pins ----
    // Pins closer than ~a pin's width on screen fold into one numbered
    // marker; tapping it zooms in until they separate. Recomputed after
    // every move. Live and soon parties anchor groups, so they're the ones
    // whose label survives.
    const groupMarkers: mapboxgl.Marker[] = [];
    let firstGrouping = true;

    const recluster = () => {
      const { ordered, byId } = pinsRef.current;
      groupMarkers.forEach((m) => m.remove());
      groupMarkers.length = 0;
      clusterOfRef.current.clear();

      const keep = new Set(selectedRef.current ? [selectedRef.current] : []);
      const groups =
        map.getZoom() >= 15.5
          ? ordered.map((p) => [p.id])
          : groupOverlapping(
              ordered.map((p) => {
                const pt = map.project([p.longitude, p.latitude]);
                return { id: p.id, x: pt.x, y: pt.y };
              }),
              60, // a group marker plus its halo and label, so markers never touch
              keep
            );

      for (const ids of groups) {
        const members = ids.map((id) => byId.get(id)!);
        const single = ids.length === 1;
        ids.forEach((id) =>
          markersRef.current.get(id)?.el.classList.toggle("is-clustered", !single)
        );
        if (single) continue;

        // Sit on the anchor (most urgent) pin, not the average: anchors
        // are always a radius apart, so group markers never overlap.
        const lng = members[0].longitude;
        const lat = members[0].latitude;
        const live = members.filter((p) => p.live).length;

        const el = document.createElement("button");
        el.type = "button";
        el.className = cn("spuds-pin spuds-cluster", live > 0 && "is-live");
        el.setAttribute(
          "aria-label",
          `${ids.length} parties here${live ? `, ${live} happening now` : ""}${
            members.some((p) => p.yourGame) ? ", one with a game you play" : ""
          }. Zoom in to see them`
        );
        if (members.some((p) => p.yourGame)) el.appendChild(yourGameBadge());
        if (members.some((p) => p.pulse)) {
          const ring = document.createElement("span");
          ring.className = "spuds-pulse";
          ring.setAttribute("aria-hidden", "true");
          el.appendChild(ring);
        }
        const dot = document.createElement("span");
        dot.className = cn(
          "spuds-marker spuds-cluster-dot",
          firstGrouping && animatePins && "is-arriving"
        );
        dot.textContent = String(ids.length);
        el.appendChild(dot);
        // the group's most urgent label (members are in priority order)
        const label = members.find((p) => p.label)?.label;
        if (label) {
          const pill = document.createElement("span");
          pill.className = "spuds-pill";
          pill.textContent = label;
          pill.setAttribute("aria-hidden", "true");
          el.appendChild(pill);
        }
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          const b = new mapboxgl.LngLatBounds();
          members.forEach((p) => b.extend([p.longitude, p.latitude]));
          const ne = b.getNorthEast();
          const sw = b.getSouthWest();
          const duration = reducedMotion() ? 0 : 500;
          if (Math.abs(ne.lat - sw.lat) < 0.002 && Math.abs(ne.lng - sw.lng) < 0.002) {
            map.easeTo({ center: [lng, lat], zoom: Math.min(map.getZoom() + 2, 17), duration });
          } else {
            map.fitBounds(b, {
              padding: { top: 110, left: 60, right: 60, bottom: insetRef.current + 60 },
              maxZoom: 16,
              duration,
            });
          }
        });
        const hovered = highlightedRef.current;
        if (hovered && ids.includes(hovered)) el.classList.add("is-hovered");
        ids.forEach((id) => clusterOfRef.current.set(id, el));
        groupMarkers.push(
          new mapboxgl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map)
        );
      }
      // groups drop in with the pins the first time only
      if (ordered.length > 0) firstGrouping = false;
    };
    reclusterRef.current = recluster;
    map.on("moveend", recluster);
    map.on("resize", recluster);

    // Only once the map is really up: if it never loads (e.g. the token is
    // refused on a preview domain), the list simply shows every party.
    map.on("load", () => {
      loadedRef.current = true;
      report();
      map.on("moveend", report);
      // The canvas often grows after load (the sheet and search band are
      // measured late). A resize doesn't fire moveend, so without this the
      // list keeps counting only the first, smaller view.
      map.on("resize", report);
      recluster();
      // the first-visit glide, if the camera asked for one
      const pending = onLoadRef.current;
      onLoadRef.current = null;
      pending?.();
    });

    // The box changes size after first paint (the search band is measured,
    // the sheet moves, the window turns). Mapbox only listens for window
    // resizes, so without this its canvas keeps its first size.
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(containerRef.current);

    setMap(map);

    const markers = markersRef.current;
    const clusterOf = clusterOfRef.current;
    return () => {
      reclusterRef.current = null;
      onLoadRef.current = null;
      loadedRef.current = false;
      framedRef.current = false;
      pinsRef.current = { ordered: [], byId: new Map() };
      clusterOf.clear();
      ro.disconnect();
      map.remove(); // takes every marker with it
      mapRef.current = null;
      markers.clear();
      setMap(null);
    };
  }, [token]);

  // ---- 2. pins: add new ones, redraw changed ones in place, drop gone ones ----
  useEffect(() => {
    if (!map) return;
    const markers = markersRef.current;
    const keep = new Set(located.map((p) => p.id));
    for (const [id, m] of markers) {
      if (!keep.has(id)) {
        m.marker.remove();
        markers.delete(id);
      }
    }

    // New pins drop in nearest-first (unless motion is reduced). Pins
    // already on the map are redrawn where they stand.
    const animatePins = !reducedMotion();
    const c = centerRef.current;
    const byDistance = located
      .filter((p) => !markers.has(p.id))
      .map((p) => ({
        id: p.id,
        d: (p.latitude - c.lat) ** 2 + (p.longitude - c.lng) ** 2,
      }))
      .sort((a, b) => a.d - b.d)
      .map((x) => x.id);
    let pulseIndex = 0;

    for (const p of located) {
      const phaseS = p.pulse ? (pulseIndex++ % 4) * 0.6 : 0;
      const existing = markers.get(p.id);
      if (existing) {
        drawPin(existing.el, p, { arriving: false, delayMs: 0, phaseS });
        const at = existing.marker.getLngLat();
        if (at.lng !== p.longitude || at.lat !== p.latitude) {
          existing.marker.setLngLat([p.longitude, p.latitude]);
        }
        continue;
      }
      // Mapbox positions the outer element with an inline transform, so
      // everything that scales or moves lives on the children.
      const el = document.createElement("button");
      el.type = "button";
      el.className = "spuds-pin";
      drawPin(el, p, {
        arriving: animatePins,
        delayMs: Math.min(400, byDistance.indexOf(p.id) * 40),
        phaseS,
      });
      el.classList.toggle("is-selected", p.id === selectedRef.current);
      el.classList.toggle("is-hovered", p.id === highlightedRef.current);
      el.addEventListener("click", (e) => {
        e.stopPropagation(); // don't let the map's click clear it
        onSelectRef.current(p.id);
      });
      el.addEventListener("mouseenter", () => onHoverRef.current?.(p.id));
      el.addEventListener("mouseleave", () => onHoverRef.current?.(null));
      const marker = new mapboxgl.Marker({ element: el })
        .setLngLat([p.longitude, p.latitude])
        .addTo(map);
      markers.set(p.id, { marker, el });
    }

    const rank = (p: MapParty) => (p.live ? 0 : p.pulse ? 1 : p.label ? 2 : 3);
    pinsRef.current = {
      ordered: [...located].sort((a, b) => rank(a) - rank(b)),
      byId: new Map(located.map((p) => [p.id, p])),
    };
    reclusterRef.current?.();
  }, [map, located]);

  // ---- 3. the camera: where the pins and the viewer are ----
  // Runs when the map is up, when pins are added, removed or moved, and
  // when the viewer's location or the chosen area changes. Not when a pin
  // is merely relabelled (the clock ticking), so the view never jumps
  // under someone's thumb.
  useEffect(() => {
    if (!map) return;
    const plan = framePlan(located, home);
    const first = !framedRef.current;
    framedRef.current = true;
    const motion = !reducedMotion();
    // later moves glide; the first placement is instant (the map is blank)
    const duration = first || !motion ? 0 : 600;
    const inset = insetRef.current;
    // top leaves room for the "near you tonight" chip
    const padding = { top: 96, left: 40, right: 40, bottom: inset + 32 };
    onLoadRef.current = null;

    switch (plan.kind) {
      case "stay":
        // Nothing to frame. A new centre (an area with no parties) still
        // takes the map there, as the first build did.
        if (!first) map.easeTo({ center: [center.lng, center.lat], zoom: 11, duration });
        return;
      case "town":
        // Stay on their town, empty, so "host the first one" makes sense.
        map.easeTo({ center: plan.center, zoom: plan.zoom, duration });
        return;
      case "one":
        map.easeTo({
          center: plan.center,
          zoom: plan.zoom,
          padding: { top: 0, left: 0, right: 0, bottom: inset },
          duration,
        });
        return;
      case "fit": {
        const bounds = new mapboxgl.LngLatBounds(plan.southWest, plan.northEast);
        // First visit this session: the camera eases in to frame the pins
        // once the map has drawn. Afterwards (and with reduced motion) no fuss.
        const intro = motion && !sessionStorage.getItem(INTRO_KEY) && located.length > 0;
        if (!intro) {
          map.fitBounds(bounds, { padding, maxZoom: 14, duration });
          return;
        }
        const glide = () => {
          sessionStorage.setItem(INTRO_KEY, "1");
          map.fitBounds(bounds, {
            padding: { ...padding, bottom: insetRef.current + 32 },
            maxZoom: 14,
            duration: 700,
            easing: (t) => 1 - (1 - t) ** 3,
          });
        };
        if (loadedRef.current) {
          glide();
        } else {
          // Start a little wide, then glide in once the map has drawn.
          map.jumpTo({ zoom: 10 });
          onLoadRef.current = glide;
        }
      }
    }
    // the pins' positions are what matter, not their labels
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, placement, center, home]);

  // ---- 4. the viewer: a small dot marks roughly where they are ----
  useEffect(() => {
    if (!map || !home) return;
    const me = document.createElement("span");
    me.className = "spuds-me";
    me.setAttribute("role", "img");
    me.setAttribute("aria-label", "You are here (roughly)");
    const marker = new mapboxgl.Marker({ element: me })
      .setLngLat([home.lng, home.lat])
      .addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, home]);

  // "Show all parties": frame every pin.
  useEffect(() => {
    const map = mapRef.current;
    if (!showAllSignal || !map) return;
    const all = new mapboxgl.LngLatBounds();
    let n = 0;
    for (const p of parties) {
      if (p.latitude == null || p.longitude == null) continue;
      all.extend([p.longitude, p.latitude]);
      n++;
    }
    if (n === 0) return;
    map.fitBounds(all, {
      padding: { top: 96, left: 40, right: 40, bottom: insetRef.current + 32 },
      maxZoom: 14,
      duration: reducedMotion() ? 0 : 600,
    });
    // only when asked, not when the parties change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAllSignal]);

  // Keep the framed area above the sheet as it moves.
  useEffect(() => {
    map?.easeTo({
      padding: { top: 0, left: 0, right: 0, bottom: bottomInset },
      duration: 250,
    });
  }, [map, bottomInset]);

  useEffect(() => {
    markersRef.current.forEach((m, id) => {
      m.el.classList.toggle("is-hovered", id === highlightedId);
    });
    // a hovered card whose pin is folded into a group lights up the group
    const group = highlightedId ? clusterOfRef.current.get(highlightedId) : null;
    clusterOfRef.current.forEach((el) => el.classList.toggle("is-hovered", el === group));
  }, [highlightedId, parties]);

  // Reflect the selection on the pins, and bring the chosen one into view.
  useEffect(() => {
    markersRef.current.forEach((m, id) => {
      m.el.classList.toggle("is-selected", id === selectedId);
    });
    // the selected pin always stands on its own
    reclusterRef.current?.();
    const p = parties.find((x) => x.id === selectedId);
    if (p?.latitude != null && p.longitude != null) {
      mapRef.current?.easeTo({
        center: [p.longitude, p.latitude],
        duration: 350,
      });
    }
  }, [selectedId, parties]);

  if (!token) {
    return (
      <div
        className={cn(
          "flex items-start justify-center bg-cream-100 pt-40 text-center text-sm text-soil-800/70",
          className
        )}
      >
        Map isn&apos;t configured yet.
      </div>
    );
  }

  return <div ref={containerRef} className={cn("bg-cream-100", className)} />;
}
