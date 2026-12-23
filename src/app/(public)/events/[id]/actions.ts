"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { userMessage } from "@/lib/errors";

export async function rsvp(
  eventId: string,
  input: { guests: number; message: string }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  // Capacity check → waitlist when full
  const [{ data: event }, { count: going }] = await Promise.all([
    supabase
      .from("events")
      .select("capacity, status, host_id, join_mode")
      .eq("id", eventId)
      .single(),
    supabase
      .from("event_attendees")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .eq("status", "going"),
  ]);

  if (!event || event.status !== "published")
    return { error: "This party isn't open for RSVPs." };
  if (event.host_id === user.id)
    return { error: "You're the host — you're already going!" };

  const status =
    event.join_mode === "approval"
      ? "requested"
      : (going ?? 0) >= event.capacity
        ? "waitlist"
        : "going";

  // The database has the final say (on approval parties it keeps an
  // existing spot and turns new joins into requests), so read it back.
  const { data: saved, error } = await supabase.from("event_attendees").upsert(
    {
      event_id: eventId,
      user_id: user.id,
      status,
      guests: Math.max(0, Math.min(4, input.guests)),
      // Moved to rsvp_notes by a DB trigger (private to the guest and the
      // host); "" clears an earlier note.
      message: input.message.trim(),
    },
    { onConflict: "event_id,user_id" }
  ).select("status").single();

  if (error) return { error: userMessage(error) };

  revalidatePath(`/events/${eventId}`);
  revalidatePath("/messages");
  return { status: (saved?.status ?? status) as string };
}

export async function cancelRsvp(eventId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  const { error } = await supabase
    .from("event_attendees")
    .update({ status: "cancelled" })
    .eq("event_id", eventId)
    .eq("user_id", user.id);

  if (error) return { error: userMessage(error) };

  revalidatePath(`/events/${eventId}`);
  return {};
}

export async function submitReview(
  eventId: string,
  hostId: string,
  input: { rating: number; comment: string; tags: string[] }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  const { error } = await supabase.from("reviews").insert({
    reviewer_id: user.id,
    reviewed_user_id: hostId,
    event_id: eventId,
    rating: input.rating,
    comment: input.comment.trim() || null,
    tags: input.tags,
  });

  if (error) {
    if (error.code === "23505")
      return { error: "You already reviewed this party." };
    return { error: userMessage(error) };
  }

  revalidatePath(`/events/${eventId}`);
  return {};
}

/** Host approves or declines a request to join. */
export async function respondToRequest(
  eventId: string,
  attendeeId: string,
  approve: boolean
) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("respond_to_request", {
    p_attendee_id: attendeeId,
    p_approve: approve,
  });
  if (error) return { error: userMessage(error) };

  revalidatePath(`/profile/hosting/${eventId}`);
  revalidatePath(`/events/${eventId}`);
  return { status: data as string };
}

/**
 * "I'm here", and its undo. The database decides whether it's allowed:
 * a going guest, during the party (migration 00046).
 */
export async function checkInMyself(eventId: string, here: boolean) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("check_in_myself", { p_event: eventId, p_here: here });
  if (error) {
    return {
      error: userMessage(error, here ? "Couldn't check you in. Try again." : "Couldn't undo that. Try again."),
    };
  }
  revalidatePath(`/events/${eventId}`);
  return { ok: true };
}
