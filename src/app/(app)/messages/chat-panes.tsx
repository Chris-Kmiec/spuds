"use client";

import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";
import { useParams, useRouter, useSelectedLayoutSegment } from "next/navigation";
import { useEffect, type ReactNode } from "react";

/**
 * Below lg: the list or the open chat, one at a time. From lg: both, side by
 * side (sizes in globals.css). The list lives in the layout, so moving
 * between chats keeps it and its scroll position.
 */
export function ChatPanes({
  list,
  children,
}: {
  list: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  // An open chat, or the "all conversations" page, takes the pane.
  const segment = useSelectedLayoutSegment();
  const open = useParams<{ id?: string }>().id !== undefined || segment === "all";

  // A layout isn't loaded again on its own, so ask for the latest messages on
  // coming back to the list and to the window. `ChatRoom` does it for the
  // chat that's open.
  useEffect(() => {
    if (!open) router.refresh();
  }, [open, router]);
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [router]);

  return (
    <div className="chat-panes">
      <div className={cn("chat-list space-y-4", open && "max-lg:hidden")}>
        <PageHeader
          title="Messages"
          as={open ? "h2" : "h1"}
          className="lg:px-3"
        />
        {list}
      </div>
      <div className={cn("chat-pane", !open && "chat-pane-empty")}>
        {children}
      </div>
    </div>
  );
}
