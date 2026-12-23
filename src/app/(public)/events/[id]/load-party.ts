import { ATTENDEE_COLUMNS } from "@/lib/presence";
import { createClient } from "@/lib/supabase/server";
import type {
  Attendee,
  ClanSummary,
  EventRow,
  PartySeries,
  Profile,
} from "@/lib/types";
import {
  formatEventDate,
  formatEventTime,
  timeZoneLabel,
} from "@/lib/utils";
import { cache } from "react";

export type PartyWithPeople = EventRow & {
  host: Profile;
  attendees: (Attendee & { profile: Profile })[];
  clan: ClanSummary | null;
  series: PartySeries | null;
};

/** One query per request, shared by the page and its link-preview metadata. */
export const loadParty = cache(async (id: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select(
      `*, host:profiles!events_host_id_fkey(*), attendees:event_attendees(${ATTENDEE_COLUMNS}, profile:profiles(*)), clan:communities(name, slug, image_url), series:party_series(frequency, active)`
    )
    .eq("id", id)
    .maybeSingle();
  return (data as unknown as PartyWithPeople | null) ?? null;
});

/**
 * Loads a party for someone arriving with an invite code. A signed-in
 * visitor with the right code is let in first (the database records them and
 * shows them the party from then on); a wrong code or a signed-out visitor
 * changes nothing. One call per request, so the page and its metadata agree.
 */
export const loadPartyWithInvite = cache(async (id: string, inviteCode: string | null) => {
  if (inviteCode) {
    const supabase = await createClient();
    await supabase.rpc("redeem_party_invite", { p_event: id, p_code: inviteCode });
  }
  return loadParty(id);
});

/** Who shared the link (the `?from=` username), for "Dana invited you". */
export const loadInviter = cache(async (username: string | null) => {
  if (!username) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url")
    .eq("username", username)
    .maybeSingle();
  return (
    (data as Pick<
      Profile,
      "id" | "username" | "display_name" | "avatar_url"
    > | null) ?? null
  );
});

/**
 * The one-line pitch a link preview shows under the title, e.g.
 * "Sat, Oct 4 · 6:00 PM CDT · Chicago, IL · 3 spots left · Hosted by Petey".
 * Uses the area, never the street — previews are fully public.
 */
export function describeParty(event: PartyWithPeople) {
  const going = event.attendees.filter((a) => a.status === "going").length;
  const spotsLeft = Math.max(0, event.capacity - going);
  const host = event.host.display_name ?? event.host.username;
  return [
    formatEventDate(event.start_time, event.timezone),
    `${formatEventTime(event.start_time, event.timezone)} ${timeZoneLabel(event.start_time, event.timezone)}`,
    event.area ?? event.location_name,
    spotsLeft > 0
      ? `${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left`
      : "Waitlist open",
    `Hosted by ${host}`,
  ]
    .filter(Boolean)
    .join(" · ");
}
