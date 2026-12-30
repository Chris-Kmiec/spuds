"use server";

import type { RepeatFrequency } from "@/lib/repeat";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { userMessage } from "@/lib/errors";
import { knownTz } from "@/lib/utils";

/** The forms send an end after midnight as the next day, so this is a mistake. */
function endsBeforeItStarts(start: string, end: string | null) {
  return !!end && new Date(end) <= new Date(start);
}
const END_ERROR = "The party has to end after it starts.";

export type NewEventInput = {
  title: string;
  description: string;
  image_url: string;
  event_type: string;
  games: string[];
  platforms: string[];
  start_time: string; // ISO
  end_time: string | null;
  timezone: string; // IANA zone the party physically happens in
  location_name: string;
  address: string;
  // Geocoded in the browser — the Mapbox token is Referer-restricted and
  // can't be used server-side. See lib/geocode.ts.
  latitude: number | null;
  longitude: number | null;
  capacity: number;
  price: number;
  skill_level: string;
  join_mode: "open" | "approval";
  visibility?: "public" | "invite";
  equipment: string;
  rules: string;
  community_id: string | null;
  repeat: RepeatFrequency | null;
};

export async function createEvent(input: NewEventInput) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  if (!input.title.trim()) return { error: "Give your party a title." };
  if (input.games.length === 0) return { error: "Pick at least one game." };
  if (!input.start_time) return { error: "Pick a date and time." };
  if (new Date(input.start_time) < new Date())
    return { error: "Start time must be in the future." };
  if (endsBeforeItStarts(input.start_time, input.end_time)) return { error: END_ERROR };

  const { data, error } = await supabase
    .from("events")
    .insert({
      host_id: user.id,
      latitude: input.latitude,
      longitude: input.longitude,
      title: input.title.trim(),
      description: input.description.trim() || null,
      image_url: input.image_url || null,
      event_type: input.event_type,
      games: input.games,
      platforms: input.platforms,
      start_time: input.start_time,
      end_time: input.end_time,
      timezone: knownTz(input.timezone),
      location_name: input.location_name.trim() || null,
      address: input.address.trim() || null,
      capacity: Math.max(2, Math.min(200, input.capacity)),
      price: Math.max(0, input.price),
      skill_level: input.skill_level,
      join_mode: input.join_mode === "approval" ? "approval" : "open",
      visibility: input.visibility === "invite" ? "invite" : "public",
      equipment: input.equipment.trim() || null,
      rules: input.rules.trim() || null,
      community_id: input.community_id,
      status: "published",
    })
    .select("id")
    .single();

  if (error) return { error: userMessage(error) };

  // The party exists now, so don't bounce the host back to the form if this
  // fails (they'd post it twice): the dashboard shows whether it repeats.
  if (input.repeat) {
    await supabase.rpc("set_party_repeat", {
      p_event_id: data.id,
      p_frequency: input.repeat,
    });
  }

  revalidatePath("/discover");
  // Straight to sharing: this is when a host is most likely to post it.
  redirect(`/events/${data.id}/share?new=1`);
}

export type EditEventInput = {
  title: string;
  description: string;
  image_url: string;
  games: string[];
  platforms: string[];
  start_time: string; // ISO
  end_time: string | null;
  location_name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  capacity: number;
  price: number;
  join_mode: "open" | "approval";
  visibility?: "public" | "invite";
  equipment: string;
  rules: string;
};

export async function editEvent(eventId: string, input: EditEventInput) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  if (!input.title.trim()) return { error: "Give your party a title." };
  if (input.games.length === 0)
    return { error: "Pick at least one game." };
  if (!input.start_time) return { error: "Pick a date and time." };
  if (endsBeforeItStarts(input.start_time, input.end_time)) return { error: END_ERROR };

  // Never shrink capacity below the number already confirmed as going.
  const { count: going } = await supabase
    .from("event_attendees")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("status", "going");
  const capacity = Math.max(going ?? 2, Math.min(200, input.capacity));

  // Only move the pin when the browser resolved a new one; a failed lookup
  // must not drop an existing party off the map.
  const movedPin =
    input.latitude != null && input.longitude != null
      ? { latitude: input.latitude, longitude: input.longitude }
      : {};

  const { error } = await supabase
    .from("events")
    .update({
      ...movedPin,
      title: input.title.trim(),
      description: input.description.trim() || null,
      image_url: input.image_url || null,
      games: input.games,
      platforms: input.platforms,
      start_time: input.start_time,
      end_time: input.end_time,
      location_name: input.location_name.trim() || null,
      // Moved into event_locations by a DB trigger; "" clears it.
      address: input.address.trim(),
      capacity,
      price: Math.max(0, input.price),
      join_mode: input.join_mode === "approval" ? "approval" : "open",
      visibility: input.visibility === "invite" ? "invite" : "public",
      equipment: input.equipment.trim() || null,
      rules: input.rules.trim() || null,
    })
    .eq("id", eventId)
    .eq("host_id", user.id); // RLS also enforces this

  if (error) return { error: userMessage(error) };

  revalidatePath(`/events/${eventId}`);
  revalidatePath("/profile/hosting", "layout");
  revalidatePath("/discover");
  redirect(`/events/${eventId}`);
}

export async function cancelEvent(eventId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  const { error } = await supabase
    .from("events")
    .update({ status: "cancelled" })
    .eq("id", eventId)
    .eq("host_id", user.id);

  if (error) return { error: userMessage(error) };

  revalidatePath("/profile/hosting", "layout");
  revalidatePath("/discover");
  return {};
}

/** Host marks a confirmed guest as present (or undoes it). Rules live in set_attendance(). */
export async function setAttendance(attendeeId: string, present: boolean) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_attendance", {
    p_attendee_id: attendeeId,
    p_present: present,
  });
  if (error) {
    // Migration 00017 not applied yet.
    if (error.code === "PGRST202")
      return { error: "Check-in isn't switched on yet." };
    return { error: userMessage(error) };
  }
  revalidatePath("/profile/hosting", "layout");
  return { checkedInAt: (data as string | null) ?? null };
}

/** Host turns repeating on, changes how often, or stops it (frequency null). */
export async function setPartyRepeat(
  eventId: string,
  frequency: RepeatFrequency | null
) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_party_repeat", {
    p_event_id: eventId,
    p_frequency: frequency,
  });
  if (error) {
    if (error.code === "PGRST202")
      return { error: "Repeating parties aren't switched on yet." };
    return { error: userMessage(error) };
  }
  revalidatePath("/profile/hosting", "layout");
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/discover");
  return {};
}

/**
 * Gives an invite-only party a new link. The old one stops working for
 * anyone who hasn't opened it yet; people already let in keep their place.
 */
export async function resetInviteLink(eventId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("reset_party_invite", { p_event: eventId });
  if (error) return { error: userMessage(error) };
  revalidatePath(`/events/${eventId}/share`);
  revalidatePath(`/events/${eventId}`);
  return { ok: true };
}
