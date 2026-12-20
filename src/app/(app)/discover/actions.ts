"use server";

import { createClient } from "@/lib/supabase/server";

/**
 * Saves where the viewer roughly is, so Discover opens near them next time.
 * Rounded to about a kilometre; only the viewer can read it back.
 */
export async function saveMyLocation(lat: number, lng: number) {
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
      latitude: Math.round(lat * 100) / 100,
      longitude: Math.round(lng * 100) / 100,
    },
    { onConflict: "user_id" },
  );
  return error ? { error: error.message } : { ok: true };
}
