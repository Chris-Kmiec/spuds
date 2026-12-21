"use client";

import { setDemoParties } from "./actions";
import { Chip } from "@/components/ui/chip";
import type { DemoMode } from "@/lib/demo";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

const OPTIONS: { mode: DemoMode; label: string; help: string }[] = [
  { mode: "show", label: "Show", help: "Demo parties appear like any other party." },
  {
    mode: "label",
    label: "Label as Example",
    help: "They appear with an \u201CExample\u201D label on cards and party pages.",
  },
  {
    mode: "hide",
    label: "Hide",
    help: "They are left out of Discover, the map, clan pages and the public list. Their links still open, marked as examples, and the demo accounts still see them.",
  },
];

/** The founder's one switch for the demo parties. Takes effect at once. */
export function DemoSwitch({ mode }: { mode: DemoMode }) {
  const router = useRouter();
  const [current, setCurrent] = useState(mode);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function choose(next: DemoMode) {
    if (next === current) return;
    setError(null);
    setCurrent(next);
    // A second tap while the first is saving is fine: saves run in order,
    // so the last choice wins.
    startTransition(async () => {
      const result = await setDemoParties(next);
      if ("error" in result && result.error) {
        setCurrent(mode);
        setError(result.error);
      } else router.refresh();
    });
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map((o) => (
          <Chip key={o.mode} selected={current === o.mode} onClick={() => choose(o.mode)}>
            {o.label}
          </Chip>
        ))}
      </div>
      <p className="mt-2 text-sm text-soil-800/70" role="status">
        {OPTIONS.find((o) => o.mode === current)!.help}
        {pending ? " Saving…" : ""}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
