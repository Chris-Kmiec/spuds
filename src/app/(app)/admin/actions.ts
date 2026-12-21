"use server";

import type { DemoMode } from "@/lib/demo";
import { userMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

/** Flips the demo-parties switch. The database checks the caller is an admin. */
export async function setDemoParties(mode: DemoMode) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_demo_parties", { p_mode: mode });
  if (error) return { error: userMessage(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}
