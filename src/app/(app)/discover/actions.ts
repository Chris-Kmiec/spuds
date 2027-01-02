"use server";

import { createClient } from "@/lib/supabase/server";
import { userMessage } from "@/lib/errors";
import { roughCoordinate } from "@/lib/utils";

/**
 * Saves where the viewer roughly is, so Discover opens near them next time.
 * Rounded to about a kilometre; only the viewer can read it back.
 */
export async function saveMyLocation(lat: number, lng: number, label?: string) {
  if (
    !Number.isFinite(lat) || !Number.isFinite(lng) ||
    Math.abs(lat) > 90 || Math.abs(lng) > 180
  ) {
    return { error: "Invalid location" };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  const { error } = await supabase.from("profile_private").upsert(
    {
      user_id: user.id,
      latitude: roughCoordinate(lat),
      longitude: roughCoordinate(lng),
    },
    { onConflict: "user_id" },
  );
  if (error) return { error: userMessage(error) };

  // A place they picked by name also becomes the area on their profile.
  const place = label?.trim().slice(0, 80);
  if (place) {
    await supabase.from("profiles").update({ location: place }).eq("id", user.id);
  }
  return { ok: true };
}
