"use client";

import { focusNextChat } from "./chat-title";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";

/** One chat in the list: a card on its own screen, a flat row (marked when
 *  it's the open one) beside a chat. */
export function ChatRow({ id, children }: { id: string; children: ReactNode }) {
  const open = useParams<{ id?: string }>().id === id;

  return (
    <Link
      href={`/messages/${id}`}
      aria-current={open ? "page" : undefined}
      className="block rounded-card"
      onClick={(e) => {
        // Not for "open in a new tab": the chat here doesn't change.
        if (!open && !e.metaKey && !e.ctrlKey && !e.shiftKey) focusNextChat();
      }}
    >
      <Card
        className={cn(
          "flex items-center gap-3 p-4 transition-colors hover:bg-cream-50 lg:border-transparent lg:bg-transparent lg:p-3 lg:shadow-none lg:hover:bg-soil-800/[0.03]",
          open &&
            "lg:border-spud-400 lg:bg-spud-400/10 lg:hover:bg-spud-400/10"
        )}
      >
        {children}
      </Card>
    </Link>
  );
}
