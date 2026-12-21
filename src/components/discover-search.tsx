"use client";

import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { EVENT_TYPES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Check, ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const WHEN = [
  { value: "weekday", label: "Weekdays" },
  { value: "weekend", label: "Weekends" },
];

/** Reads and writes Discover's filters (?q, ?when, ?type) in the URL. */
function useDiscoverParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // The URL updates a beat after router.replace, so two quick taps would
  // both start from the old query and the first would be lost. Build each
  // change on the latest one written instead.
  const latest = useRef(params.toString());
  useEffect(() => {
    latest.current = params.toString();
  }, [params]);

  function setParams(changes: Record<string, string | null>) {
    const next = new URLSearchParams(latest.current);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const qs = next.toString();
    latest.current = qs;
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  }

  return {
    q: params.get("q") ?? "",
    when: params.get("when"),
    type: params.get("type"),
    setParams,
    setParam: (key: string, value: string | null) =>
      setParams({ [key]: value }),
  };
}

function SearchInput({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const { q: urlQ, setParam } = useDiscoverParams();
  const [q, setQ] = useState(urlQ);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => {
      if (q.trim() !== urlQ) setParam("q", q.trim() || null);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-soil-800/40" />
      <Input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search parties, games…"
        aria-label="Search parties"
        className={cn("pl-11", children ? "pr-14" : undefined)}
      />
      {children}
    </div>
  );
}

/** Closes a popup on an outside click or Escape. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function Dropdown({
  label,
  anyLabel,
  options,
  value,
  onChange,
}: {
  label: string;
  anyLabel: string;
  options: readonly { value: string; label: string }[];
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const current = options.find((o) => o.value === value);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-10 items-center gap-1.5 rounded-full border-2 px-4 text-sm font-semibold transition-colors",
          current
            ? "border-spud-400 text-spud-500"
            : "border-soil-800/10 text-soil-800/70 hover:border-spud-300"
        )}
      >
        {current?.label ?? label}
        <ChevronDown className="size-4" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute left-0 top-full z-50 mt-2 min-w-48 rounded-xl border border-soil-800/5 bg-surface p-1.5 shadow-lg shadow-soil-800/10"
        >
          {[{ value: null, label: anyLabel }, ...options].map((o) => {
            const selected = (o.value ?? null) === (value ?? null);
            return (
              <button
                key={o.label}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-semibold text-soil-800/80 hover:bg-soil-800/5"
              >
                {o.label}
                {selected && <Check className="size-4 text-spud-500" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Wide screens: search plus "When" and "Type" dropdowns, sitting in the
 * top nav so Discover has a single bar.
 */
export function DiscoverSearchBar() {
  const { when, type, setParam } = useDiscoverParams();
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <SearchInput className="min-w-40 max-w-md flex-1" />
      <Dropdown
        label="When"
        anyLabel="Any day"
        options={WHEN}
        value={when}
        onChange={(v) => setParam("when", v)}
      />
      <Dropdown
        label="Type"
        anyLabel="All parties"
        options={EVENT_TYPES}
        value={type}
        onChange={(v) => setParam("type", v)}
      />
    </div>
  );
}

/**
 * Phones: one row, the search box with a filter button inside it (badged
 * with how many filters are on), plus `trailing` (the bell).
 */
export function DiscoverSearchCompact({
  trailing,
}: {
  trailing?: React.ReactNode;
}) {
  const { when, type, setParam, setParams } = useDiscoverParams();
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const active = (when ? 1 : 0) + (type ? 1 : 0);

  return (
    <div ref={ref} className="relative">
      <div className="flex items-center gap-2">
        <SearchInput className="flex-1">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={`Filters${active ? `, ${active} on` : ""}`}
            className={cn(
              "absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full transition-colors",
              active || open
                ? "bg-spud-400/10 text-spud-500"
                : "text-soil-800/70 hover:bg-soil-800/5"
            )}
          >
            <SlidersHorizontal className="size-4" />
            {active > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-spud-400 text-[10px] font-bold text-white">
                {active}
              </span>
            )}
          </button>
        </SearchInput>
        {trailing}
      </div>

      {open && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 min-w-72 space-y-4 rounded-card border border-soil-800/5 bg-surface p-4 shadow-lg shadow-soil-800/10">
          <FilterGroup
            title="When"
            options={WHEN}
            value={when}
            onChange={(v) => setParam("when", v)}
          />
          <FilterGroup
            title="Type"
            options={EVENT_TYPES}
            value={type}
            onChange={(v) => setParam("type", v)}
          />
          <div className="flex items-center justify-between border-t border-soil-800/5 pt-3">
            <button
              type="button"
              disabled={!active}
              onClick={() => setParams({ when: null, type: null })}
              className="text-sm font-semibold text-soil-800/70 disabled:opacity-40"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-xl bg-spud-400 px-5 py-2 text-sm font-semibold text-white"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function FilterGroup({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: readonly { value: string; label: string }[];
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-soil-800/70">
        {title}
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Chip
            key={o.value}
            selected={value === o.value}
            onClick={() => onChange(value === o.value ? null : o.value)}
          >
            {o.label}
          </Chip>
        ))}
      </div>
    </div>
  );
}
