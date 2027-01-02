import { ChatListStamp } from "./chat-panes";
import { ChatRow } from "./chat-row";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";
import { getBlockedIds, getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { EventRow, Message, Profile } from "@/lib/types";
import { formatEventDate } from "@/lib/utils";
import { Gamepad2 } from "lucide-react";
import Link from "next/link";

type ConvRow = {
  conversation: {
    id: string;
    type: "event" | "dm";
    event: Pick<EventRow, "title" | "start_time" | "timezone"> | null;
  };
};

/** Every chat you're in, latest message first. */
export async function ChatList() {
  const supabase = await createClient();
  const { userId } = await getCurrentProfile();

  const { data: rows } = await supabase
    .from("conversation_participants")
    .select(
      "conversation:conversations(id, type, event:events(title, start_time, timezone))",
    )
    .eq("user_id", userId!);

  const conversations = ((rows ?? []) as unknown as ConvRow[])
    .map((r) => r.conversation);

  const convIds = conversations.map((c) => c.id);

  // Latest message per conversation + participants for DM naming
  const [{ data: lastMessages }, { data: participants }] = await Promise.all([
    convIds.length
      ? supabase
          .from("messages")
          .select(
            "conversation_id, sender_id, content, created_at, sender:profiles(username, display_name)",
          )
          .in("conversation_id", convIds)
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [] }),
    convIds.length
      ? supabase
          .from("conversation_participants")
          .select(
            "conversation_id, profile:profiles(id, username, display_name, avatar_url)",
          )
          .in("conversation_id", convIds)
      : Promise.resolve({ data: [] }),
  ]);

  const latest = new Map<
    string,
    {
      content: string;
      created_at: string;
      sender: { display_name: string | null; username: string };
    }
  >();
  // The chat hides messages from people blocked (either way); so does its preview.
  const blocked = await getBlockedIds();
  for (const m of (lastMessages ?? []) as unknown as (Message & {
    sender: Profile;
  })[]) {
    if (!blocked.has(m.sender_id) && !latest.has(m.conversation_id))
      latest.set(m.conversation_id, m as never);
  }

  const others = new Map<string, Profile[]>();
  for (const p of (participants ?? []) as unknown as {
    conversation_id: string;
    profile: Profile;
  }[]) {
    if (p.profile.id === userId) continue;
    others.set(p.conversation_id, [
      ...(others.get(p.conversation_id) ?? []),
      p.profile,
    ]);
  }

  // DMs with someone blocked (either way) drop out of the inbox.
  const sorted = conversations
    .filter(
      (c) =>
        c.type !== "dm" ||
        !(others.get(c.id) ?? []).some((p) => blocked.has(p.id)),
    )
    .sort((a, b) => {
      const la = latest.get(a.id)?.created_at ?? "";
      const lb = latest.get(b.id)?.created_at ?? "";
      return lb.localeCompare(la);
    });

  if (sorted.length === 0)
    return (
      <EmptyState title="No conversations yet">
        <ChatListStamp at={Date.now()} />
        <Link href="/discover" className="font-semibold text-spud-500">
          Join a party
        </Link>{" "}
        and its chat opens here.
      </EmptyState>
    );

  return (
    <nav
      aria-label="Chats"
      data-page="split"
      className="space-y-2 lg:space-y-1"
    >
      <ChatListStamp at={Date.now()} />
      {sorted.map((c) => {
        const last = latest.get(c.id);
        const otherPeople = others.get(c.id) ?? [];
        const title =
          c.type === "event"
            ? (c.event?.title ?? "Party chat")
            : otherPeople
                .map((p) => p.display_name ?? p.username)
                .join(", ") || "Direct message";

        return (
          <ChatRow key={c.id} id={c.id}>
            {c.type === "dm" && otherPeople[0] ? (
              <Avatar
                src={otherPeople[0].avatar_url}
                name={otherPeople[0].display_name ?? otherPeople[0].username}
                size="lg"
              />
            ) : (
              <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-soil-800/5">
                <Gamepad2 className="size-6 text-soil-800/40" />
              </div>
            )}
            {/* In the narrow list beside a chat the date drops to the second
                line, so the title keeps the part that tells parties apart. */}
            <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2">
              <p className="truncate font-display font-extrabold lg:col-span-2">
                {title}
              </p>
              {c.type === "event" && c.event && (
                <span className="text-xs text-soil-800/70 lg:order-last">
                  {formatEventDate(c.event.start_time, c.event.timezone)}
                </span>
              )}
              <p className="col-span-2 truncate text-sm text-soil-800/70 lg:col-span-1">
                {last
                  ? `${last.sender?.display_name?.split(" ")[0] ?? last.sender?.username ?? "Player"}: ${last.content}`
                  : "Say hi"}
              </p>
            </div>
          </ChatRow>
        );
      })}
    </nav>
  );
}

export function ChatListSkeleton() {
  return (
    <div data-page="split" className="space-y-2 lg:space-y-1">
      <LoadingLabel>Loading messages</LoadingLabel>
      <Skeleton className="h-[5.625rem] rounded-card" />
      <Skeleton className="h-[5.625rem] rounded-card" />
      <Skeleton className="h-[5.625rem] rounded-card" />
      <Skeleton className="h-[5.625rem] rounded-card" />
    </div>
  );
}
