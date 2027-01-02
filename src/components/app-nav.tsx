import { BottomNav, TopNav } from "@/components/bottom-nav";
import { NotificationBell } from "@/components/notification-bell";

/**
 * The signed-in app's navigation: bottom tabs on phones, a top bar (with
 * the notification bell) on wider screens. CSS decides which one shows.
 * The layout loads the unread count (`getUnreadCount`) together with its
 * other reads and passes it in, so the nav adds no round trip of its own.
 */
export function AppNav({ userId, unread }: { userId: string; unread: number }) {
  return (
    <>
      <TopNav
        bell={<NotificationBell userId={userId} initialUnread={unread} />}
      />
      <BottomNav />
    </>
  );
}
