import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getBlockedIds, getUserId } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { EventRow, Message, Profile } from "@/lib/types";
import { formatEventDate } from "@/lib/utils";
import { Gamepad2 } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "Messages" };

type ConvRow = {
  conversation: {
    id: string;
    type: "event" | "dm";
    event: Pick<EventRow, "title" | "start_time" | "timezone"> | null;
  };
};

export default async function MessagesPage() {
  const supabase = await createClient();
  const userId = await getUserId();

  // DMs with someone blocked (either way) drop out of the inbox; the block
  // list needs only the viewer's id, so it loads with the conversations.
  const [{ data: rows }, blocked] = await Promise.all([
    supabase
      .from("conversation_participants")
      .select(
        "conversation:conversations(id, type, event:events(title, start_time, timezone))",
      )
      .eq("user_id", userId!),
    getBlockedIds(),
  ]);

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

  return (
    <div className="space-y-4">
      <PageHeader title="Messages" />

      {sorted.length === 0 && (
        <EmptyState title="No conversations yet">
          <Link href="/discover" className="font-semibold text-spud-500">
            Join a party
          </Link>{" "}
          and its chat opens here.
        </EmptyState>
      )}

      <div className="space-y-2">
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
            <Link key={c.id} href={`/messages/${c.id}`} className="block">
              <Card className="flex items-center gap-3 p-4 transition-colors hover:bg-cream-50">
                {c.type === "dm" && otherPeople[0] ? (
                  <Avatar
                    src={otherPeople[0].avatar_url}
                    name={
                      otherPeople[0].display_name ?? otherPeople[0].username
                    }
                    size="lg"
                  />
                ) : (
                  <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-soil-800/5">
                    <Gamepad2 className="size-6 text-soil-800/40" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate font-display font-extrabold">
                      {title}
                    </p>
                    {c.type === "event" && c.event && (
                      <span className="shrink-0 text-xs text-soil-800/70">
                        {formatEventDate(c.event.start_time, c.event.timezone)}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-sm text-soil-800/70">
                    {last
                      ? `${last.sender?.display_name?.split(" ")[0] ?? last.sender?.username ?? "Player"}: ${last.content}`
                      : "Say hi"}
                  </p>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
