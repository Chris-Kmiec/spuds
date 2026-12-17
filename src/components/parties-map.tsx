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
};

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

    for (const p of located) {
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", p.title);
      el.className = "spuds-marker";
      el.innerHTML = partyIconSvg(p.event_type);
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
