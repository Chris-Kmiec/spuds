"use client";

import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { EVENT_TYPES } from "@/lib/constants";
import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** Search box and filter chips. `trailing` sits beside the search box. */
export function DiscoverFilters({ trailing }: { trailing?: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => {
      if (q !== (params.get("q") ?? "")) setParam("q", q.trim() || null);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const activeType = params.get("type");
  const activeWhen = params.get("when");

  return (
    <div className="space-y-3 lg:flex lg:items-center lg:gap-3 lg:space-y-0">
      <div className="flex items-center gap-2 lg:w-[26rem] lg:shrink-0">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-soil-800/40" />
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search parties, games…"
            aria-label="Search parties"
            className="pl-11"
          />
        </div>
        {trailing}
      </div>

      <div className="scroll-rail flex gap-2 overflow-x-auto pb-1 lg:min-w-0 lg:flex-1 lg:pb-0">
        {[
          { value: "weekday", label: "Weekdays" },
          { value: "weekend", label: "Weekends" },
        ].map((w) => (
          <Chip
            key={w.value}
            selected={activeWhen === w.value}
            onClick={() =>
              setParam("when", activeWhen === w.value ? null : w.value)
            }
            className="shrink-0"
          >
            {w.label}
          </Chip>
        ))}
        {EVENT_TYPES.map((t) => (
          <Chip
            key={t.value}
            selected={activeType === t.value}
            onClick={() =>
              setParam("type", activeType === t.value ? null : t.value)
            }
            className="shrink-0"
          >
            {t.label}
          </Chip>
        ))}
      </div>
    </div>
  );
}
