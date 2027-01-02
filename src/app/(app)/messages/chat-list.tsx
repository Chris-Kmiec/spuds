import { ChatRow } from "./chat-row";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";
import { getBlockedIds, getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { chunk, latestMessage, sortInbox, visibleInbox } from "@/lib/inbox";
import type { EventRow, Profile } from "@/lib/types";
import { formatEventDate } from "@/lib/utils";
import { Gamepad2 } from "lucide-react";
import Link from "next/link";

type Preview = {
  content: string;
  created_at: string;
  sender: Pick<Profile, "username" | "display_name"> | null;
};

type ConvRow = {
  conversation: {
    id: string;
    type: "event" | "dm";
    event: Pick<EventRow, "title" | "start_time" | "timezone"> | null;
    /** At most one: the newest, from the embed's order and limit. */
    messages: Preview[];
  } | null;
};

type Other = Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;

/** Ids per `in.(...)` request, so the URL stays well under the gateway's limit. */
const IDS_PER_REQUEST = 100;

/** Every chat you're in, latest message first. */
export async function ChatList({ showAll = false }: { showAll?: boolean } = {}) {
  const supabase = await createClient();
  // The chat hides messages from people blocked (either way); so does its
  // preview, and DMs with them drop out of the inbox.
  const [{ userId }, blocked] = await Promise.all([getCurrentProfile(), getBlockedIds()]);

  // Every conversation with its latest message, in one request. The embed
  // is ordered and limited per conversation, so a busy chat can't crowd
  // the others' previews out, and nothing grows with how much was said.
  let query = supabase
    .from("conversation_participants")
    .select(
      "conversation:conversations(id, type, event:events(title, start_time, timezone), messages(content, created_at, sender:profiles(username, display_name)))",
    )
    .eq("user_id", userId!)
    .order("created_at", { referencedTable: "conversation.messages", ascending: false })
    .limit(1, { referencedTable: "conversation.messages" });
  if (blocked.size > 0)
    query = query.not("conversation.messages.sender_id", "in", `(${[...blocked].join(",")})`);
  const { data: rows } = await query;

  const conversations = sortInbox(
    ((rows ?? []) as unknown as ConvRow[])
      .map((r) => r.conversation)
      .filter((c): c is NonNullable<ConvRow["conversation"]> => c !== null),
  );
  const shown = visibleInbox(conversations, { showAll });

  // The other people in the DMs on screen, for their name and face.
  const dmIds = shown.filter((c) => c.type === "dm").map((c) => c.id);
  const participantPages = await Promise.all(
    chunk(dmIds, IDS_PER_REQUEST).map((ids) =>
      supabase
        .from("conversation_participants")
        .select(
          "conversation_id, profile:profiles(id, username, display_name, avatar_url)",
        )
        .in("conversation_id", ids)
        .neq("user_id", userId!),
    ),
  );
  const others = new Map<string, Other[]>();
  for (const page of participantPages)
    for (const p of (page.data ?? []) as unknown as {
      conversation_id: string;
      profile: Other | null;
    }[]) {
      if (!p.profile) continue;
      others.set(p.conversation_id, [
        ...(others.get(p.conversation_id) ?? []),
        p.profile,
      ]);
    }

  const sorted = shown.filter(
    (c) =>
      c.type !== "dm" ||
      !(others.get(c.id) ?? []).some((p) => blocked.has(p.id)),
  );

  if (sorted.length === 0)
    return (
      <EmptyState title="No conversations yet">
        <Link href="/discover" className="font-semibold text-spud-500">
          Join a party
        </Link>{" "}
        and its chat opens here.
      </EmptyState>
    );

  return (
    <>
    <nav
      aria-label="Chats"
      data-page="split"
      className="space-y-2 lg:space-y-1"
    >
      {sorted.map((c) => {
        const last = latestMessage(c.messages);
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
    {shown.length < conversations.length && (
      <Link
        href="/messages/all"
        className="block px-1 text-sm font-semibold text-spud-500 lg:px-3"
      >
        Show all {conversations.length} conversations
      </Link>
    )}
    </>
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
