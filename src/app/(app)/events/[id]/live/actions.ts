"use server";

import { ON_MY_WAY, type OnMyWayKind } from "@/lib/live";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

function notReady(code?: string) {
  // Migration 00021 not applied yet.
  return code === "PGRST202" ? "Party mode isn't switched on yet." : null;
}

/** Host sets (or clears, with "") what's being played right now. */
export async function setNowPlaying(eventId: string, game: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_now_playing", {
    p_event_id: eventId,
    p_game: game,
  });
  if (error) return { error: notReady(error.code) ?? error.message };
  revalidatePath(`/events/${eventId}`, "layout");
  return { ok: true };
}

/** Host sets (or clears, with "") how guests get in. */
export async function setArrivalNote(eventId: string, note: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_arrival_note", {
    p_event_id: eventId,
    p_note: note,
  });
  if (error) return { error: notReady(error.code) ?? error.message };
  revalidatePath(`/events/${eventId}/live`);
  return { ok: true };
}

/** A guest drops "On my way!" (or "running late") into the party chat. */
export async function postOnMyWay(eventId: string, kind: OnMyWayKind) {
  const content = ON_MY_WAY[kind];
  if (!content) return { error: "Unknown message." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Log in first." };

  const { data: convo } = await supabase
    .from("conversations")
    .select("id")
    .eq("event_id", eventId)
    .maybeSingle();
  if (!convo) return { error: "This party has no chat yet." };

  // RLS only lets chat members (host and confirmed guests) post.
  const { error } = await supabase
    .from("messages")
    .insert({ conversation_id: convo.id, sender_id: user.id, content });
  if (error) return { error: "Couldn't post to the party chat." };
  revalidatePath(`/events/${eventId}/live`);
  return { ok: true };
}
