"use client";

import { Chip } from "@/components/ui/chip";
import type { JoinPolicy, PlaceType } from "@/lib/types";

/**
 * "Where's the party?" and, for venues, "Who can join?". Home parties always
 * need the host's approval, so they don't get the second question.
 * Spec: docs/design/host-approval.md
 */
export function PlacePicker({
  place,
  policy,
  onPlace,
  onPolicy,
}: {
  /** Null until the host picks one (new parties start unanswered). */
  place: PlaceType | null;
  policy: JoinPolicy;
  onPlace: (place: PlaceType) => void;
  onPolicy: (policy: JoinPolicy) => void;
}) {
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Where's the party?">
        <p className="mb-2 text-sm font-semibold">Where&apos;s the party?</p>
        <div className="flex flex-wrap gap-2">
          <Chip selected={place === "home"} onClick={() => onPlace("home")}>
            At my place
          </Chip>
          <Chip selected={place === "venue"} onClick={() => onPlace("venue")}>
            At a venue
          </Chip>
        </div>
        {place === "home" && (
          <p className="mt-2 text-xs text-soil-800/60">
            You&apos;ll approve each guest before they see your address.
          </p>
        )}
      </div>
      {place === "venue" && (
        <div role="group" aria-label="Who can join?">
          <p className="mb-2 text-sm font-semibold">Who can join?</p>
          <div className="flex flex-wrap gap-2">
            <Chip selected={policy === "auto"} onClick={() => onPolicy("auto")}>
              Anyone
            </Chip>
            <Chip
              selected={policy === "approve"}
              onClick={() => onPolicy("approve")}
            >
              I&apos;ll approve each guest
            </Chip>
          </div>
        </div>
      )}
    </div>
  );
}
