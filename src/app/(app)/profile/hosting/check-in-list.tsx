"use client";

import { setAttendance } from "../../create/actions";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Attendee, Profile } from "@/lib/types";
import { Check } from "lucide-react";
import { useState, useTransition } from "react";

type Guest = Attendee & { profile: Profile };

/** Host-only list for marking who actually showed up. */
export function CheckInList({ guests }: { guests: Guest[] }) {
  const [checked, setChecked] = useState(
    () =>
      new Map(guests.map((g) => [g.id, Boolean(g.checked_in_at)] as const)),
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const here = [...checked.values()].filter(Boolean).length;

  function toggle(id: string) {
    const next = !checked.get(id);
    setError(null);
    setBusy(id);
    setChecked((m) => new Map(m).set(id, next)); // optimistic
    startTransition(async () => {
      const res = await setAttendance(id, next);
      if ("error" in res && res.error) {
        setChecked((m) => new Map(m).set(id, !next));
        setError(res.error);
      }
      setBusy(null);
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">Guests</p>
        <p className="text-xs text-soil-800/70">
          {here} of {guests.length} here
        </p>
      </div>
      <p className="text-sm text-soil-800/70">
        Guests check themselves in when they arrive, so there&apos;s nothing you
        need to do. Use the buttons only to fix a mistake.
      </p>
      {guests.map((g) => {
        const name = g.profile.display_name ?? g.profile.username;
        const isHere = checked.get(g.id);
        return (
          <div key={g.id} className="flex items-center gap-2 text-sm">
            <Avatar src={g.profile.avatar_url} name={name} size="sm" />
            <span className="min-w-0 flex-1 truncate font-semibold">
              {name}
              {g.guests > 0 && (
                <span className="font-normal text-soil-800/70">
                  {" "}
                  +{g.guests}
                </span>
              )}
            </span>
            {isHere ? (
              <button
                type="button"
                onClick={() => toggle(g.id)}
                disabled={busy === g.id}
                aria-label={`Undo check-in for ${name}`}
                className="disabled:opacity-50"
              >
                <Badge tone="positive">
                  <Check className="size-4" /> Here
                </Badge>
              </button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => toggle(g.id)}
                disabled={busy === g.id}
              >
                Check in
              </Button>
            )}
          </div>
        );
      })}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
