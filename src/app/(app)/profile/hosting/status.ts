import { partyEnd } from "@/lib/map-pins";
import type { Attendee, EventRow, PartySeries, Profile } from "@/lib/types";

export type HostedEvent = EventRow & {
  attendees: (Attendee & { profile: Profile })[];
  series: PartySeries | null;
};

/** A host-facing word for where a party is at. Never the raw database status. */
export function statusLabel(e: Pick<EventRow, "status" | "start_time" | "end_time">) {
  if (e.status === "cancelled") return "Cancelled";
  if (e.status === "draft") return "Draft";
  if (e.status === "completed" || partyEnd(e) < Date.now())
    return "Done";
  if (new Date(e.start_time) <= new Date()) return "Happening now";
  return "Live";
}
