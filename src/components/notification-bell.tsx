"use client";

import { createClient } from "@/lib/supabase/client";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";

/**
 * Bell with a live unread count. Seeded from the server, then kept current
 * via a realtime subscription to the user's own notification inserts.
 */
export function NotificationBell({
  userId,
  initialUnread,
}: {
  userId: string;
  initialUnread: number;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [unread, setUnread] = useState(initialUnread);
  // A page can show two bells (top nav + Discover's search band, one hidden
  // by CSS), so each needs its own channel name.
  const instance = useId();

  useEffect(() => {
    const channel = supabase
      .channel(`notifications:${userId}:${instance}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => setUnread((n) => n + 1)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, userId, instance]);

  return (
    <Link
      href="/notifications"
      aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ""}`}
      className="relative block shrink-0 rounded-full bg-surface p-2.5 shadow-sm shadow-soil-800/5 transition-colors hover:bg-cream-100"
      onClick={() => setUnread(0)}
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
