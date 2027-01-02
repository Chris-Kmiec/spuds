"use server";

import { createClient } from "@/lib/supabase/server";
import { SIGNUP_AGREEMENT, TERMS_VERSION } from "@/lib/legal-status";
import { roughCoordinate, safeNext } from "@/lib/utils";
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

  // Coordinates are private: only this user can read them back. Even so we
  // keep a rough point, never where they are standing (docs/legal/privacy.md).
  const located =
    input.latitude != null && input.longitude != null &&
    Math.abs(input.latitude) <= 90 && Math.abs(input.longitude) <= 180;
  const { error: privError } = await supabase
    .from("profile_private")
    .upsert(
      {
        user_id: user.id,
        latitude: located ? roughCoordinate(input.latitude!) : null,
        longitude: located ? roughCoordinate(input.longitude!) : null,
      },
      { onConflict: "user_id" }
    );
  if (privError) return { error: userMessage(privError) };

  // Signing up means agreeing to the Terms (the signup screen says so and,
  // for email signups, has a box to tick). Everyone passes through here once,
  // whichever way they signed up, so this is where it is recorded if it
  // wasn't already. Switched off until a lawyer approves the wording.
  if (SIGNUP_AGREEMENT) await supabase.rpc("accept_terms", { p_version: TERMS_VERSION });

  revalidatePath("/", "layout");
  redirect(safeNext(next));
}
