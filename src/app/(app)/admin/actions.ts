"use server";

import type { DemoMode } from "@/lib/demo";
import { userMessage } from "@/lib/errors";
import { liveUserId } from "@/lib/supabase/claims";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

/** Flips the demo-parties switch. The database checks the caller is an admin. */
export async function setDemoParties(mode: DemoMode) {
  const supabase = await createClient();
  // Confirmed with the Auth server: a session signed out elsewhere can't flip it.
  if (!(await liveUserId(supabase))) return { error: "Please sign in again." };
  const { error } = await supabase.rpc("set_demo_parties", { p_mode: mode });
  if (error) return { error: userMessage(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}
