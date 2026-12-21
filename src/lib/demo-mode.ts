import { parseDemoMode, type DemoMode } from "@/lib/demo";
import { createClient } from "@/lib/supabase/server";
import { cache } from "react";

/** The current demo-parties setting, read once per request. Falls back to "show". */
export const getDemoMode = cache(async (): Promise<DemoMode> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "demo_parties")
    .maybeSingle();
  return parseDemoMode(data?.value);
});
