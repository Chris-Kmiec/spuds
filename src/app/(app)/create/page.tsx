import { EventWizard } from "./event-wizard";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { Community } from "@/lib/types";

export const metadata = { title: "Host a party" };

export default async function CreatePage() {
  const supabase = await createClient();
  const { userId, profile } = await getCurrentProfile();

  // Communities the user belongs to (to optionally host under)
  const { data: memberships } = await supabase
    .from("community_members")
    .select("community:communities(id, name)")
    .eq("user_id", userId!);

  const communities = (memberships ?? [])
    .map((m) => m.community as unknown as Pick<Community, "id" | "name">)
    .filter(Boolean);

  return (
    <EventWizard
      communities={communities}
      near={
        profile?.latitude != null && profile.longitude != null
          ? { lat: profile.latitude, lng: profile.longitude }
          : null
      }
    />
  );
}
