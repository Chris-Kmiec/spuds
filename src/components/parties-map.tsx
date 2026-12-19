"use client";

import "mapbox-gl/dist/mapbox-gl.css";
import type { Bounds } from "@/lib/discover-sheet";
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
  /** pill under the pin: "Live", "8 PM", "Tmrw", "Sat" (lib/map-pins) */
  label?: string | null;
  /** going count; shown as a bubble on the pin when above zero */
  going?: number;
  fullness?: "almost" | "full" | null;
  live?: boolean;
  /** the soft "something's happening" ring (at most three pins) */
  pulse?: boolean;
};

const INTRO_KEY = "spuds-map-intro";

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function pinAriaLabel(p: MapParty) {
  return [
    p.title,
    p.live ? "happening now" : p.label,
    p.going ? `${p.going} going` : null,
    p.fullness === "full" ? "full, waitlist open" : p.fullness === "almost" ? "almost full" : null,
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

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "mapbox://styles/mapbox/dark-v11"
        : "mapbox://styles/mapbox/light-v11",
      center: [center.lng, center.lat],
      zoom: 11,
      attributionControl: false,
    });
    mapRef.current = map;

    const report = () => {
      const b = map.getBounds();
      if (!b) return;
      onViewChangeRef.current?.({
        west: b.getWest(),
        south: b.getSouth(),
        east: b.getEast(),
        north: b.getNorth(),
      });
    };
    // Only once the map is really up: if it never loads (e.g. the token is
    // refused on a preview domain), the list simply shows every party.
    map.on("load", () => {
      report();
      map.on("moveend", report);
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
      !reducedMotion() && !sessionStorage.getItem(INTRO_KEY) && located.length > 1;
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

    const padding = { top: 48, left: 40, right: 40, bottom: insetRef.current + 32 };
    if (located.length === 1) {
      map.jumpTo({
        center: [located[0].longitude!, located[0].latitude!],
        zoom: 13,
        padding: { top: 0, left: 0, right: 0, bottom: insetRef.current },
      });
    } else if (intro) {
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
    } else if (located.length > 1) {
      map.fitBounds(bounds, { padding, maxZoom: 14, duration: 0 });
    }

    // The box changes size after first paint (the search band is measured,
    // the sheet moves, the window turns). Mapbox only listens for window
    // resizes, so without this its canvas keeps its first size.
    const container = containerRef.current;
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(container);

    const markers = markersRef.current;
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      markers.clear();
    };
  }, [parties, center, token]);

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
  }, [highlightedId, parties]);

  // Reflect the selection on the pins, and bring the chosen one into view.
  useEffect(() => {
    markersRef.current.forEach((el, id) => {
      el.classList.toggle("is-selected", id === selectedId);
    });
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
          "flex items-start justify-center bg-cream-100 pt-40 text-center text-sm text-soil-800/50",
          className
        )}
      >
        Map isn&apos;t configured yet.
      </div>
    );
  }

  return <div ref={containerRef} className={cn("bg-cream-100", className)} />;
}
