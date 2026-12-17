"use client";

import { setPartyRepeat } from "../../create/actions";
import { Chip } from "@/components/ui/chip";
import {
  describeRepeat,
  REPEAT_OPTIONS,
  type RepeatFrequency,
} from "@/lib/repeat";
import { Repeat } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/** Host dashboard: how an upcoming party repeats, changeable in one tap. */
export function RepeatControl({
  eventId,
  startTime,
  timezone,
  current,
}: {
  eventId: string;
  startTime: string;
  timezone: string;
  current: RepeatFrequency | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function choose(next: RepeatFrequency | null) {
    if (next === value || pending) return;
    const before = value;
    setValue(next);
    setError(null);
    startTransition(async () => {
      const result = await setPartyRepeat(eventId, next);
      if (result.error) {
        setValue(before);
        setError(result.error);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-2 border-t border-soil-800/5 pt-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <Repeat className="size-4 text-soil-800/50" />
        {value ? describeRepeat(value, startTime, timezone) : "Doesn't repeat"}
      </p>
      <div className="flex flex-wrap gap-2">
        <Chip selected={value === null} onClick={() => choose(null)}>
          Just once
        </Chip>
        {REPEAT_OPTIONS.map((o) => (
          <Chip
            key={o.value}
            selected={value === o.value}
            onClick={() => choose(o.value)}
          >
            {o.label}
          </Chip>
        ))}
      </div>
      {value && (
        <p className="text-xs text-soil-800/50">
          The next one opens for RSVPs when this one ends, and its guests get a
          heads-up.
        </p>
      )}
      {error && <p className="text-sm font-medium text-red-500">{error}</p>}
    </div>
  );
}
