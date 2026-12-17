import { BottomNav, TopNav } from "@/components/bottom-nav";
import { NotificationBell } from "@/components/notification-bell";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in app's navigation: bottom tabs on phones, a top bar (with
 * the notification bell) on wider screens. CSS decides which one shows.
 */
export async function AppNav() {
  const { userId } = await getCurrentProfile();
  if (!userId) return null;

  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("read", false);

  return (
    <>
      <TopNav
        bell={<NotificationBell userId={userId} initialUnread={count ?? 0} />}
      />
      <BottomNav />
    </>
  );
}
