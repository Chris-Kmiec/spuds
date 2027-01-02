"use client";

import { PageHeader } from "@/components/ui/page-header";
import { ROUTER_CACHE_SECONDS } from "@/lib/router-cache";
import { cn } from "@/lib/utils";
import { useParams, useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type MutableRefObject,
  type ReactNode,
} from "react";

/** When the list now on screen was rendered on the server (ms since epoch). */
const ListRenderedAt = createContext<MutableRefObject<number | null>>({
  current: null,
});

/**
 * Rendered inside `ChatList`, so `ChatPanes` knows how old the list it shows
 * is. A list the browser kept from a moment ago needn't be fetched again.
 */
export function ChatListStamp({ at }: { at: number }) {
  const renderedAt = useContext(ListRenderedAt);
  useEffect(() => {
    renderedAt.current = at;
  }, [renderedAt, at]);
  return null;
}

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
  const open = useParams<{ id?: string }>().id !== undefined;
  const listRenderedAt = useRef<number | null>(null);

  // A layout isn't loaded again on its own, so ask for the latest messages on
  // coming back to the list and to the window. `ChatRoom` does it for the
  // chat that's open. A list rendered within the router cache window is
  // current enough (a refresh would also throw away every other screen the
  // browser kept, see staleTimes in next.config.ts); one older than that, or
  // not on screen yet, is fetched as before.
  useEffect(() => {
    if (open) return;
    const at = listRenderedAt.current;
    if (at !== null && Date.now() - at < ROUTER_CACHE_SECONDS * 1000) return;
    router.refresh();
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
        <ListRenderedAt.Provider value={listRenderedAt}>{list}</ListRenderedAt.Provider>
      </div>
      <div className={cn("chat-pane", !open && "chat-pane-empty")}>
        {children}
      </div>
    </div>
  );
}
