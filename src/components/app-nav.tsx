import { BottomNav, TopNav } from "@/components/bottom-nav";
import { NotificationBell } from "@/components/notification-bell";
import { getUnreadCount } from "@/lib/data";
import { getUserId } from "@/lib/supabase/server";

/**
 * The signed-in app's navigation: bottom tabs on phones, a top bar (with
 * the notification bell) on wider screens. CSS decides which one shows.
 */
export async function AppNav() {
  const userId = await getUserId();
  if (!userId) return null;

  const count = await getUnreadCount(userId);

  return (
    <>
      <TopNav
        bell={<NotificationBell userId={userId} initialUnread={count} />}
      />
      <BottomNav />
    </>
  );
}
