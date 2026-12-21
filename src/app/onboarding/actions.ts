"use server";

import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/utils";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { userMessage } from "@/lib/errors";

export async function saveOnboarding(input: {
  favorite_games: string[];
  platforms: string[];
  play_styles: string[];
  availability: string[];
  goals: string[];
  location: string;
  latitude: number | null;
  longitude: number | null;
}, next?: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error: gpError } = await supabase.from("gaming_profiles").upsert(
    {
      user_id: user.id,
      favorite_games: input.favorite_games,
      platforms: input.platforms,
      play_styles: input.play_styles,
      availability: input.availability,
      goals: input.goals,
    },
    { onConflict: "user_id" }
  );
  if (gpError) return { error: userMessage(gpError) };

  const { error: pError } = await supabase
    .from("profiles")
    .update({
      location: input.location || null,
      onboarded: true,
    })
    .eq("id", user.id);
  if (pError) return { error: userMessage(pError) };

  // Coordinates are private: only this user can read them back.
  const { error: privError } = await supabase
    .from("profile_private")
    .upsert(
      { user_id: user.id, latitude: input.latitude, longitude: input.longitude },
      { onConflict: "user_id" }
    );
  if (privError) return { error: userMessage(privError) };

  revalidatePath("/", "layout");
  redirect(safeNext(next));
}
