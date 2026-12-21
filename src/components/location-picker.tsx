"use client";

import { AddressPreview } from "@/components/ui/address-preview";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  newSearchSession,
  placeSearchEnabled,
  retrievePlace,
  suggestPlaces,
  type PlaceSuggestion,
} from "@/lib/place-search";
import { cn } from "@/lib/utils";
import { Home, LoaderCircle, MapPin, Search, Store } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

type Coords = { latitude: number; longitude: number } | null;

const PRIVACY_HINT =
  "Only you and confirmed guests see the street address. Everyone else sees the city and an approximate spot on the map.";

/**
 * "Where's the party?": search a venue or address and pick it, which fills
 * the venue name, the street address and the map pin together. Hosting at
 * home, or somewhere search doesn't know, falls back to typing it in.
 */
export function LocationPicker({
  venue,
  address,
  onVenueChange,
  onAddressChange,
  onCoordsChange,
  near = null,
}: {
  venue: string;
  address: string;
  onVenueChange: (v: string) => void;
  onAddressChange: (v: string) => void;
  /** null keeps a saved party's pin where it is */
  onCoordsChange: (c: Coords) => void;
  /** the host's rough location, to rank nearby places first */
  near?: { lat: number; lng: number } | null;
}) {
  const [mode, setMode] = useState<"search" | "picked" | "manual">(() =>
    !placeSearchEnabled ? "manual" : address.trim() ? "picked" : "search",
  );

  if (mode === "manual") {
    return (
      <div className="space-y-4">
        <Field label="Venue name">
          <Input
            value={venue}
            onChange={(e) => onVenueChange(e.target.value)}
            placeholder="Pixel Arcade Bar, or My place"
          />
        </Field>
        <div className="space-y-1.5">
          <Field label="Street address and city" hint={PRIVACY_HINT}>
            <Input
              value={address}
              onChange={(e) => onAddressChange(e.target.value)}
              placeholder="123 Woodward Ave, Detroit"
            />
          </Field>
          <AddressPreview
            address={address}
            venue={venue}
            onResolved={onCoordsChange}
          />
        </div>
        {placeSearchEnabled && (
          <button
            type="button"
            onClick={() => setMode("search")}
            className="flex items-center gap-1.5 text-sm font-semibold text-spud-600"
          >
            <Search className="size-4" />
            Search for a place instead
          </button>
        )}
      </div>
    );
  }

  if (mode === "picked") {
    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <span className="block text-sm font-semibold">Where</span>
          <div className="flex items-start gap-3 rounded-xl border border-soil-800/10 bg-surface p-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-spud-400/15 text-spud-600">
              <MapPin className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {venue.trim() || "Address"}
              </p>
              <p className="text-xs text-soil-800/70">{address}</p>
            </div>
            <button
              type="button"
              onClick={() => setMode("search")}
              className="shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold text-spud-600 hover:bg-spud-400/10"
            >
              Change
            </button>
          </div>
          <span className="block text-xs text-soil-800/70">{PRIVACY_HINT}</span>
        </div>
        <Field
          label="Venue name"
          hint="What guests will see, so keep it short."
        >
          <Input
            value={venue}
            onChange={(e) => onVenueChange(e.target.value)}
            placeholder="My place"
          />
        </Field>
      </div>
    );
  }

  return (
    <PlaceSearch
      near={near}
      onPick={(p) => {
        onVenueChange(p.name);
        onAddressChange(p.address);
        onCoordsChange({ latitude: p.latitude, longitude: p.longitude });
        setMode("picked");
      }}
      onManual={() => setMode("manual")}
    />
  );
}

function PlaceSearch({
  near,
  onPick,
  onManual,
}: {
  near: { lat: number; lng: number } | null;
  onPick: (p: {
    name: string;
    address: string;
    latitude: number;
    longitude: number;
  }) => void;
  onManual: () => void;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const session = useRef(newSearchSession());
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(-1);
  const [picking, setPicking] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      const found = await suggestPlaces(q, session.current, near, controller.signal);
      if (controller.signal.aborted) return;
      setResults(found);
      setActive(-1);
      setSearching(false);
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, near]);

  async function pick(s: PlaceSuggestion) {
    setPicking(s.id);
    setFailed(false);
    const place = await retrievePlace(s.id, session.current);
    setPicking(null);
    if (!place) {
      setFailed(true);
      return;
    }
    // The next search is a new billing session.
    session.current = newSearchSession();
    onPick(place);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!results.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      void pick(results[active]);
    } else if (e.key === "Escape") {
      setResults([]);
    }
  }

  const q = query.trim();
  const open = results.length > 0;

  // On a phone the suggestions open below the fold, under the bottom bar and
  // the keyboard. Lift the search box to the top of the screen so they show.
  useEffect(() => {
    if (open && window.innerWidth < 768) {
      boxRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }, [open]);

  return (
    <div ref={boxRef} className="scroll-mt-4 space-y-2">
      <label className="block space-y-1.5">
        <span className="block text-sm font-semibold">Where&apos;s the party?</span>
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-soil-800/40" />
          <Input
            ref={inputRef}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search a venue or address"
            className="pl-10 pr-10"
          />
          {searching && (
            <LoaderCircle className="absolute right-4 top-1/2 size-4 -translate-y-1/2 animate-spin text-soil-800/40" />
          )}
        </div>
      </label>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Places"
          className="overflow-hidden rounded-xl border border-soil-800/10 bg-surface"
        >
          {results.map((s, i) => {
            const Icon = s.kind === "venue" ? Store : MapPin;
            return (
              <li
                key={s.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
              >
                <button
                  type="button"
                  onClick={() => void pick(s)}
                  onMouseEnter={() => setActive(i)}
                  disabled={picking !== null}
                  className={cn(
                    "flex w-full items-start gap-3 px-3 py-2.5 text-left",
                    i > 0 && "border-t border-soil-800/5",
                    i === active && "bg-spud-400/10",
                  )}
                >
                  <Icon className="mt-0.5 size-4 shrink-0 text-soil-800/40" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{s.name}</span>
                    {(s.detail || s.miles != null) && (
                      <span className="block truncate text-xs text-soil-800/70">
                        {s.miles != null &&
                          `${s.miles < 10 ? s.miles.toFixed(1) : Math.round(s.miles)} mi · `}
                        {s.detail}
                      </span>
                    )}
                  </span>
                  {picking === s.id && (
                    <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin text-soil-800/40" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {failed && (
        <p className="text-xs text-soil-800/70">
          We couldn&apos;t load that place. Try again, or enter the address yourself.
        </p>
      )}
      {!open && !searching && q.length >= 3 && (
        <p className="text-xs text-soil-800/70">No places found for &ldquo;{q}&rdquo;.</p>
      )}

      <button
        type="button"
        onClick={onManual}
        className="flex items-center gap-1.5 text-sm font-semibold text-spud-600"
      >
        <Home className="size-4" />
        At home, or somewhere not listed? Enter the address
      </button>
    </div>
  );
}
