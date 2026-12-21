"use client";

import { Input } from "@/components/ui/input";
import {
  newSearchSession,
  placeSearchEnabled,
  retrieveArea,
  suggestAreas,
  type AreaSuggestion,
  type PickedArea,
} from "@/lib/place-search";
import { cn } from "@/lib/utils";
import { ChevronDown, LoaderCircle, LocateFixed, MapPin, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

/**
 * "Detroit, MI · Change": shows which area Discover is looking at and lets
 * people move it, by city or ZIP, or to where they are right now. For anyone
 * who said no to location access, this is the only way off the default city.
 */
export function AreaPicker({
  label,
  onPick,
  onUseMyLocation,
  className,
}: {
  label: string;
  onPick: (area: PickedArea) => void;
  /** null when the browser can't share a location */
  onUseMyLocation: (() => Promise<boolean>) | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex max-w-full items-center gap-1.5 rounded-full py-1 pr-2 text-sm font-semibold text-soil-800/80"
      >
        <MapPin className="size-4 shrink-0 text-spud-500" />
        <span className="truncate">{label}</span>
        <span className="shrink-0 text-spud-600">· Change</span>
        <ChevronDown className={cn("size-4 shrink-0 text-spud-600 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <AreaPanel
          onUseMyLocation={onUseMyLocation}
          onPick={(a) => {
            onPick(a);
            setOpen(false);
          }}
          onDone={() => setOpen(false)}
        />
      )}
    </div>
  );
}

function AreaPanel({
  onPick,
  onUseMyLocation,
  onDone,
}: {
  onPick: (a: PickedArea) => void;
  onUseMyLocation: (() => Promise<boolean>) | null;
  onDone: () => void;
}) {
  const listId = useId();
  const session = useRef(newSearchSession());
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AreaSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const t = setTimeout(async () => {
      const found = await suggestAreas(q, session.current, controller.signal);
      if (controller.signal.aborted) return;
      setResults(found);
      setSearching(false);
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(t);
    };
  }, [query]);

  async function pick(s: AreaSuggestion) {
    setPicking(s.id);
    setMessage(null);
    const area = await retrieveArea(s.id, session.current);
    setPicking(null);
    if (!area) {
      setMessage("We couldn't load that place. Try again.");
      return;
    }
    session.current = newSearchSession();
    onPick(area);
  }

  async function useMine() {
    if (!onUseMyLocation) return;
    setLocating(true);
    setMessage(null);
    const ok = await onUseMyLocation();
    setLocating(false);
    if (ok) onDone();
    else
      setMessage(
        "Your browser didn't share a location. Allow it in your browser settings, or search for a city.",
      );
  }

  return (
    <div className="absolute left-0 right-0 top-full z-50 mt-2 min-w-72 space-y-3 rounded-card border border-soil-800/5 bg-surface p-3 shadow-lg shadow-soil-800/10">
      {placeSearchEnabled && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-soil-800/40" />
          <Input
            autoFocus
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-label="City, neighborhood or ZIP"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="City, neighborhood or ZIP"
            className="pl-10 pr-10"
          />
          {searching && (
            <LoaderCircle className="absolute right-4 top-1/2 size-4 -translate-y-1/2 animate-spin text-soil-800/40" />
          )}
        </div>
      )}

      {results.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Areas" className="-mx-1">
          {results.map((s) => (
            <li key={s.id} role="option" aria-selected={false}>
              <button
                type="button"
                onClick={() => void pick(s)}
                disabled={picking !== null}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-spud-400/10"
              >
                <MapPin className="size-4 shrink-0 text-soil-800/40" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{s.name}</span>
                  {s.detail && (
                    <span className="block truncate text-xs text-soil-800/60">{s.detail}</span>
                  )}
                </span>
                {picking === s.id && (
                  <LoaderCircle className="size-4 shrink-0 animate-spin text-soil-800/40" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {onUseMyLocation && (
        <button
          type="button"
          onClick={() => void useMine()}
          disabled={locating}
          className="flex w-full items-center gap-3 rounded-xl px-1 py-1.5 text-left text-sm font-semibold text-spud-600"
        >
          {locating ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <LocateFixed className="size-4" />
          )}
          Use my current location
        </button>
      )}

      {message && <p className="text-xs text-soil-800/60">{message}</p>}
    </div>
  );
}
