"use client";

import { Chip } from "@/components/ui/chip";
import type { EventRow } from "@/lib/types";

/** "Who can join?" for the create wizard and edit form. */
export function JoinModePicker({
  value,
  onChange,
}: {
  value: EventRow["join_mode"];
  onChange: (v: EventRow["join_mode"]) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">Who can join?</p>
      <div className="flex flex-wrap gap-2">
        <Chip selected={value === "open"} onClick={() => onChange("open")}>
          Anyone
        </Chip>
        <Chip selected={value === "approval"} onClick={() => onChange("approval")}>
          Request to join
        </Chip>
      </div>
      <p className="mt-2 text-xs text-soil-800/70">
        {value === "approval"
          ? "You approve each guest first. They see the address only once you say yes."
          : "Anyone can grab a spot. Request to join is good for parties at your place."}
      </p>
    </div>
  );
}
