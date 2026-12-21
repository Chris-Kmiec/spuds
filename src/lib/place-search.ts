/**
 * Venue and address search for the hosting flow, on Mapbox's Search Box API
 * (the older geocoder behind lib/geocode.ts has no venue data).
 *
 * BROWSER ONLY, for the same reason as lib/geocode.ts: the token is
 * URL-restricted to getspuds.com and Mapbox checks the Referer.
 *
 * Search Box bills per session: every suggest call while someone types, then
 * one retrieve when they pick, share a session token. Make a new token for
 * each search, not for each keystroke.
 */

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
const BASE = "https://api.mapbox.com/search/searchbox/v1";

/** Without a token (local dev, tests) the form falls back to typed fields. */
export const placeSearchEnabled = !!TOKEN;

export type PlaceSuggestion = {
  id: string;
  /** Venue name, or the street address for a plain address */
  name: string;
  /** The rest of the address, to tell same-named places apart */
  detail: string;
  kind: "venue" | "address";
  /** miles from the host, when we know where they are */
  miles: number | null;
};

export type PickedPlace = {
  /** Venue name; empty for a plain street address */
  name: string;
  /** "Street, City, ST", the shape the party area is worked out from */
  address: string;
  latitude: number;
  longitude: number;
};

export function newSearchSession() {
  return crypto.randomUUID();
}

function withoutCountry(s: string | undefined) {
  return (s ?? "").replace(/,\s*United States$/, "");
}

type SuggestResponse = {
  suggestions?: {
    mapbox_id: string;
    feature_type: string;
    name: string;
    full_address?: string;
    place_formatted?: string;
    /** metres from `origin`, when one was sent */
    distance?: number;
  }[];
};

export async function suggestPlaces(
  query: string,
  session: string,
  near: { lat: number; lng: number } | null,
  signal?: AbortSignal,
): Promise<PlaceSuggestion[]> {
  if (!TOKEN || query.trim().length < 3) return [];
  const params = new URLSearchParams({
    q: query.trim(),
    access_token: TOKEN,
    session_token: session,
    limit: "10",
    country: "us",
    language: "en",
    types: "poi,address",
    // Nearest first: the host's saved spot, else a guess from their IP.
    proximity: near ? `${near.lng},${near.lat}` : "ip",
  });
  if (near) params.set("origin", `${near.lng},${near.lat}`);
  try {
    const res = await fetch(`${BASE}/suggest?${params}`, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as SuggestResponse;
    // Mapbox ranks by how well the name matches, so "board game" can put a
    // café three states away first. Nearest first reads better here.
    const ranked = [...(data.suggestions ?? [])];
    if (near) {
      ranked.sort(
        (a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity),
      );
    }
    return ranked.slice(0, 6).map((s) => {
      const venue = s.feature_type === "poi";
      return {
        id: s.mapbox_id,
        name: s.name,
        detail: withoutCountry(venue ? s.full_address : s.place_formatted),
        kind: venue ? "venue" : "address",
        miles: s.distance != null ? s.distance / 1609.34 : null,
      };
    });
  } catch {
    return [];
  }
}

type RetrieveResponse = {
  features?: {
    geometry?: { coordinates?: [number, number] };
    properties?: {
      feature_type?: string;
      name?: string;
      address?: string;
      full_address?: string;
      context?: {
        address?: { name?: string };
        place?: { name?: string };
        locality?: { name?: string };
        region?: { region_code?: string; name?: string };
      };
    };
  }[];
};

export async function retrievePlace(
  id: string,
  session: string,
): Promise<PickedPlace | null> {
  if (!TOKEN) return null;
  const params = new URLSearchParams({ access_token: TOKEN, session_token: session });
  try {
    const res = await fetch(`${BASE}/retrieve/${encodeURIComponent(id)}?${params}`);
    if (!res.ok) return null;
    const data = (await res.json()) as RetrieveResponse;
    const f = data.features?.[0];
    const [longitude, latitude] = f?.geometry?.coordinates ?? [];
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

    const p = f!.properties ?? {};
    const ctx = p.context ?? {};
    const street = p.address ?? ctx.address?.name ?? "";
    const city = ctx.place?.name ?? ctx.locality?.name ?? "";
    const state = ctx.region?.region_code ?? ctx.region?.name ?? "";
    const address =
      [street, city, state].filter(Boolean).join(", ") ||
      withoutCountry(p.full_address);

    return {
      name: p.feature_type === "poi" ? (p.name ?? "") : "",
      address,
      latitude: latitude!,
      longitude: longitude!,
    };
  } catch {
    return null;
  }
}

export type AreaSuggestion = { id: string; name: string; detail: string };
export type PickedArea = { label: string; latitude: number; longitude: number };

/** Cities, towns, neighbourhoods and ZIP codes, for "where should Discover look?" */
export async function suggestAreas(
  query: string,
  session: string,
  signal?: AbortSignal,
): Promise<AreaSuggestion[]> {
  if (!TOKEN || query.trim().length < 2) return [];
  const params = new URLSearchParams({
    q: query.trim(),
    access_token: TOKEN,
    session_token: session,
    limit: "6",
    country: "us",
    language: "en",
    types: "place,locality,neighborhood,postcode",
    proximity: "ip",
  });
  try {
    const res = await fetch(`${BASE}/suggest?${params}`, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as SuggestResponse;
    return (data.suggestions ?? []).map((s) => ({
      id: s.mapbox_id,
      name: s.name,
      detail: withoutCountry(s.place_formatted),
    }));
  } catch {
    return [];
  }
}

export async function retrieveArea(
  id: string,
  session: string,
): Promise<PickedArea | null> {
  if (!TOKEN) return null;
  const params = new URLSearchParams({ access_token: TOKEN, session_token: session });
  try {
    const res = await fetch(`${BASE}/retrieve/${encodeURIComponent(id)}?${params}`);
    if (!res.ok) return null;
    const data = (await res.json()) as RetrieveResponse;
    const f = data.features?.[0];
    const [longitude, latitude] = f?.geometry?.coordinates ?? [];
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    const p = f!.properties ?? {};
    const state = p.context?.region?.region_code ?? "";
    const label = [p.name, state].filter(Boolean).join(", ");
    return { label, latitude: latitude!, longitude: longitude! };
  } catch {
    return null;
  }
}
