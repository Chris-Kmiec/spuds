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
import { useRef, useState, useTransition } from "react";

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
  const [, startTransition] = useTransition();
  // What the host has tapped most recently, and what the server last agreed
  // to. Saves run one at a time; when one finishes and the host has since
  // tapped something else, that gets saved next, so a quick second tap is
  // never lost.
  const wanted = useRef(current);
  const saved = useRef(current);
  const saving = useRef(false);

  function choose(next: RepeatFrequency | null) {
    if (next === wanted.current) return;
    wanted.current = next;
    setValue(next);
    setError(null);
    if (saving.current) return;
    startTransition(() => save(next));
  }

  async function save(next: RepeatFrequency | null) {
    saving.current = true;
    const result = await setPartyRepeat(eventId, next);
    if (!result.error) saved.current = next;
    if (wanted.current !== next) {
      // The host tapped again while this one was saving: save that instead.
      return save(wanted.current);
    }
    saving.current = false;
    if (result.error) {
      wanted.current = saved.current;
      setValue(saved.current);
      setError(result.error);
    } else {
      router.refresh();
    }
  }

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <Repeat className="size-4 text-soil-800/70" />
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
        <p className="text-xs text-soil-800/70">
          The next one opens for RSVPs when this one ends, and its guests get a
          heads-up.
        </p>
      )}
      {error && <p className="text-sm font-medium text-red-500">{error}</p>}
    </div>
  );
}
