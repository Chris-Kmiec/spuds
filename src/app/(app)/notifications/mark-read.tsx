"use client";

import { createClient } from "@/lib/supabase/client";
import { useEffect } from "react";

/**
 * Marks everything read once the inbox has been viewed.
 *
 * Runs in the browser, straight against Supabase: row-level security
 * ("users update own notifications", migration 00008) limits the update to
 * the signed-in person's own rows, so no server action is needed. That
 * saves a function run and two auth lookups every time the inbox opens, and
 * tapping a notification while the update is in flight no longer makes the
 * router refresh the destination a second time.
 */
export function MarkAllRead({ userId, hasUnread }: { userId: string; hasUnread: boolean }) {
  useEffect(() => {
    if (!hasUnread) return;
    // The query builder sends nothing until it is awaited. A failure only
    // leaves the rows unread for the next visit, so it is not reported.
    void createClient()
      .from("notifications")
      .update({ read: true })
      .eq("user_id", userId)
      .eq("read", false)
      .then(
        () => undefined,
        () => undefined,
      );
  }, [hasUnread, userId]);
  return null;
}
