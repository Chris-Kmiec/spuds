"use client";

import { markAllNotificationsRead } from "./actions";
import { noteNotificationsSeen } from "@/components/notification-bell";
import { useEffect } from "react";

/** Marks everything read once the inbox has been viewed. */
export function MarkAllRead({ hasUnread }: { hasUnread: boolean }) {
  useEffect(() => {
    noteNotificationsSeen();
    if (hasUnread) markAllNotificationsRead();
  }, [hasUnread]);
  return null;
}
