"use client";

import "mapbox-gl/dist/mapbox-gl.css";
import type { Bounds } from "@/lib/discover-sheet";
import { groupOverlapping, neighbourhoodIds } from "@/lib/map-pins";
import { partyIconSvg } from "@/lib/party-icons";
import { cn } from "@/lib/utils";
import mapboxgl from "mapbox-gl";
import { useEffect, useRef } from "react";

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

/**
 * Full-bleed party map for Discover. Controlled: the screen owns which pin
 * is selected, and hears about the visible area so its list can follow it.
 * `bottomInset` is how much of the map the bottom sheet covers, so pins
 * are framed in the part you can actually see.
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
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<Map<string, HTMLElement>>(new Map());
  // party id -> the group marker it's folded into, when pins overlap
  const clusterOfRef = useRef<Map<string, HTMLElement>>(new Map());
  const reclusterRef = useRef<(() => void) | null>(null);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;

  // Latest callbacks/inset without rebuilding the map on every render.
  const onSelectRef = useRef(onSelect);
  const onViewChangeRef = useRef(onViewChange);
  const onHoverRef = useRef(onHover);
  onHoverRef.current = onHover;
  const insetRef = useRef(bottomInset);
  onSelectRef.current = onSelect;
  onViewChangeRef.current = onViewChange;
  insetRef.current = bottomInset;

  useEffect(() => {
    if (!token || !containerRef.current) return;
    mapboxgl.accessToken = token;

    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: dark
        ? "mapbox://styles/mapbox/dark-v11"
        : "mapbox://styles/mapbox/light-v11",
      center: [center.lng, center.lat],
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
    // Only once the map is really up: if it never loads (e.g. the token is
    // refused on a preview domain), the list simply shows every party.
    map.on("load", () => {
      report();
      map.on("moveend", report);
      // The canvas often grows after load (the sheet and search band are
      // measured late). A resize doesn't fire moveend, so without this the
      // list keeps counting only the first, smaller view.
      map.on("resize", report);
    });

    // Tapping empty map clears the selection.
    map.on("click", () => onSelectRef.current(null));

    const located = parties.filter(
      (p) => p.latitude != null && p.longitude != null
    );
    const bounds = new mapboxgl.LngLatBounds();

    // First visit this session: pins drop in nearest-first and the camera
    // eases to frame them. Afterwards (and with reduced motion) no fuss.
    const intro =
      !reducedMotion() && !sessionStorage.getItem(INTRO_KEY) && located.length > 0;
    const animatePins = !reducedMotion();
    const byDistance = located
      .map((p) => ({
        id: p.id,
        d: (p.latitude! - center.lat) ** 2 + (p.longitude! - center.lng) ** 2,
      }))
      .sort((a, b) => a.d - b.d)
      .map((x) => x.id);
    let pulseIndex = 0;

    for (const p of located) {
      // Mapbox positions the outer element with an inline transform, so
      // everything that scales or moves lives on the children.
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", pinAriaLabel(p));
      el.className = cn("spuds-pin", p.live && "is-live");

      if (p.pulse) {
        const ring = document.createElement("span");
        ring.className = "spuds-pulse";
        ring.style.setProperty("--phase", `${(pulseIndex++ % 4) * 0.6}s`);
        ring.setAttribute("aria-hidden", "true");
        el.appendChild(ring);
      }

      const dot = document.createElement("span");
      dot.className = cn("spuds-marker", animatePins && "is-arriving");
      dot.style.setProperty(
        "--delay",
        `${Math.min(400, byDistance.indexOf(p.id) * 40)}ms`
      );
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

      el.addEventListener("click", (e) => {
        e.stopPropagation(); // don't let the map's click clear it
        onSelectRef.current(p.id);
      });
      el.addEventListener("mouseenter", () => onHoverRef.current?.(p.id));
      el.addEventListener("mouseleave", () => onHoverRef.current?.(null));
      markersRef.current.set(p.id, el);
      new mapboxgl.Marker({ element: el })
        .setLngLat([p.longitude!, p.latitude!])
        .addTo(map);
      bounds.extend([p.longitude!, p.latitude!]);
    }

    // ---- grouping overlapping pins ----
    // Pins closer than ~a pin's width on screen fold into one numbered
    // marker; tapping it zooms in until they separate. Recomputed after
    // every move. Live and soon parties anchor groups, so they're the ones
    // whose label survives.
    const byId = new Map(located.map((p) => [p.id, p]));
    const rank = (p: MapParty) => (p.live ? 0 : p.pulse ? 1 : p.label ? 2 : 3);
    const ordered = [...located].sort((a, b) => rank(a) - rank(b));
    const groupMarkers: mapboxgl.Marker[] = [];
    let firstGrouping = true;

    const recluster = () => {
      groupMarkers.forEach((m) => m.remove());
      groupMarkers.length = 0;
      clusterOfRef.current.clear();

      const keep = new Set(selectedRef.current ? [selectedRef.current] : []);
      const groups =
        map.getZoom() >= 15.5
          ? ordered.map((p) => [p.id])
          : groupOverlapping(
              ordered.map((p) => {
                const pt = map.project([p.longitude!, p.latitude!]);
                return { id: p.id, x: pt.x, y: pt.y };
              }),
              60, // a group marker plus its halo and label, so markers never touch
              keep
            );

      for (const ids of groups) {
        const members = ids.map((id) => byId.get(id)!);
        const single = ids.length === 1;
        ids.forEach((id) =>
          markersRef.current.get(id)?.classList.toggle("is-clustered", !single)
        );
        if (single) continue;

        // Sit on the anchor (most urgent) pin, not the average: anchors
        // are always a radius apart, so group markers never overlap.
        const lng = members[0].longitude!;
        const lat = members[0].latitude!;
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
          members.forEach((p) => b.extend([p.longitude!, p.latitude!]));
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
        ids.forEach((id) => clusterOfRef.current.set(id, el));
        groupMarkers.push(
          new mapboxgl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map)
        );
      }
      firstGrouping = false;
    };
    reclusterRef.current = recluster;
    map.on("moveend", recluster);
    map.on("resize", recluster);
    map.once("load", recluster);

    // Open on the viewer's neighbourhood (them + parties within ~3 miles,
    // or the nearest one) rather than the whole city, so what's close sits
    // apart instead of folding into one big group. A small dot marks them.
    if (home) {
      const near = new Set(
        neighbourhoodIds(located, { latitude: home.lat, longitude: home.lng })
      );
      const frame = new mapboxgl.LngLatBounds();
      frame.extend([home.lng, home.lat]);
      located
        .filter((p) => near.has(p.id))
        .forEach((p) => frame.extend([p.longitude!, p.latitude!]));
      bounds.setNorthEast(frame.getNorthEast());
      bounds.setSouthWest(frame.getSouthWest());

      const me = document.createElement("span");
      me.className = "spuds-me";
      me.setAttribute("role", "img");
      me.setAttribute("aria-label", "You are here (roughly)");
      new mapboxgl.Marker({ element: me }).setLngLat([home.lng, home.lat]).addTo(map);
    }

    // top leaves room for the "near you tonight" chip
    const padding = { top: 96, left: 40, right: 40, bottom: insetRef.current + 32 };
    // framing several points (or the viewer plus a party)
    const nothingNear =
      !!home &&
      neighbourhoodIds(located, { latitude: home.lat, longitude: home.lng }).length === 0;
    const canFit = home ? !nothingNear : located.length > 1;
    if (nothingNear) {
      // Stay on their town, empty, so "host the first one" makes sense.
      map.jumpTo({ center: [home!.lng, home!.lat], zoom: 11 });
    } else if (!canFit && located.length === 1) {
      map.jumpTo({
        center: [located[0].longitude!, located[0].latitude!],
        zoom: 13,
        padding: { top: 0, left: 0, right: 0, bottom: insetRef.current },
      });
    } else if (canFit && intro) {
      // Start a little wide, then glide in once the map has drawn.
      map.jumpTo({ zoom: 10 });
      map.once("load", () => {
        sessionStorage.setItem(INTRO_KEY, "1");
        map.fitBounds(bounds, {
          padding: { ...padding, bottom: insetRef.current + 32 },
          maxZoom: 14,
          duration: 700,
          easing: (t) => 1 - (1 - t) ** 3,
        });
      });
    } else if (canFit) {
      map.fitBounds(bounds, { padding, maxZoom: 14, duration: 0 });
    }

    // The box changes size after first paint (the search band is measured,
    // the sheet moves, the window turns). Mapbox only listens for window
    // resizes, so without this its canvas keeps its first size.
    const container = containerRef.current;
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(container);

    recluster();

    const markers = markersRef.current;
    const clusterOf = clusterOfRef.current;
    return () => {
      reclusterRef.current = null;
      clusterOf.clear();
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      markers.clear();
    };
  }, [parties, center, home, token]);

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
    mapRef.current?.easeTo({
      padding: { top: 0, left: 0, right: 0, bottom: bottomInset },
      duration: 250,
    });
  }, [bottomInset]);

  useEffect(() => {
    markersRef.current.forEach((el, id) => {
      el.classList.toggle("is-hovered", id === highlightedId);
    });
    // a hovered card whose pin is folded into a group lights up the group
    const group = highlightedId ? clusterOfRef.current.get(highlightedId) : null;
    clusterOfRef.current.forEach((el) => el.classList.toggle("is-hovered", el === group));
  }, [highlightedId, parties]);

  // Reflect the selection on the pins, and bring the chosen one into view.
  useEffect(() => {
    markersRef.current.forEach((el, id) => {
      el.classList.toggle("is-selected", id === selectedId);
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
