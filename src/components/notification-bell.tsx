"use client";

import { createClient } from "@/lib/supabase/client";
import { createUnreadStore } from "@/lib/unread-store";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";

/**
 * One channel per person, however many bells the page shows. The database
 * broadcasts `notification` on the private topic `user:<id>` for every new
 * row (migration 00053); only that person can join the topic.
 */
const store = createUnreadStore((userId, onNew) => {
  const supabase = createClient();
  const channel = supabase
    .channel(`user:${userId}`, { config: { private: true } })
    .on("broadcast", { event: "notification" }, onNew);
  // Private topics need the person's token in the join itself. The client
  // fetches it asynchronously; joining before it has arrived sends the
  // join without it, which Realtime refuses (and takes seconds to), so
  // wait for it first.
  let gone = false;
  void supabase.realtime.setAuth().then(() => {
    if (!gone) channel.subscribe();
  });
  return () => {
    gone = true;
    supabase.removeChannel(channel);
  };
});

/**
 * Bell with a live unread count. Seeded from the server, then kept current
 * by the shared store above.
 */
export function NotificationBell({
  userId,
  initialUnread,
}: {
  userId: string;
  initialUnread: number;
}) {
  const unread = useSyncExternalStore(
    (onChange) => store.subscribe(userId, onChange),
    () => store.get(userId, initialUnread),
    () => initialUnread
  );

  useEffect(() => {
    store.seed(userId, initialUnread);
    return store.acquire(userId);
  }, [userId, initialUnread]);

  return (
    <Link
      href="/notifications"
      aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ""}`}
      className="relative block shrink-0 rounded-full bg-surface p-2.5 shadow-sm shadow-soil-800/5 transition-colors hover:bg-cream-100"
      onClick={() => store.set(userId, 0)}
    >
      <Bell className="size-5 text-soil-800/70" />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-spud-400 px-1 text-xs font-bold text-white">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
