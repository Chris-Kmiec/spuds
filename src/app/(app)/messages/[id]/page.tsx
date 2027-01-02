import { ChatTitle } from "../chat-title";
import { ChatRoom } from "./chat-room";
import { getBlockedIds, getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { EventRow, Message, Profile } from "@/lib/types";
import { formatEventDate, formatEventTime } from "@/lib/utils";
import { BackLink } from "@/components/ui/back-link";
import Link from "next/link";
import { notFound } from "next/navigation";

/** What the chat shows about each person; the rest of their profile stays out of the page. */
type Participant = Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  // The viewer and their block list don't depend on the conversation, so
  // they start now and are collected below.
  const viewerPromise = getCurrentProfile();
  const blockedPromise = getBlockedIds();

  // RLS already restricts to participants; a null here means no access or bad id.
  const { data: conversation } = await supabase
    .from("conversations")
    .select("id, type, event:events(id, title, start_time, timezone)")
    .eq("id", id)
    .maybeSingle();

  if (!conversation) notFound();

  const [{ data: latest }, { data: participantRows }] = await Promise.all([
    supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("conversation_participants")
      .select("profile:profiles(id, username, display_name, avatar_url)")
      .eq("conversation_id", id),
  ]);
  // Already in flight since the top of the page; this only collects them.
  const [{ userId }, blocked] = await Promise.all([viewerPromise, blockedPromise]);

  // The latest 200, then oldest first for reading.
  const messages = ((latest ?? []) as Message[]).reverse();

  const participants = ((participantRows ?? []) as unknown as {
    profile: Participant;
  }[])
    .map((r) => r.profile);

  const event = conversation.event as unknown as Pick<
    EventRow,
    "id" | "title" | "start_time" | "timezone"
  > | null;

  const title =
    conversation.type === "event"
      ? (event?.title ?? "Party chat")
      : participants
          .filter((p) => p.id !== userId)
          .map((p) => p.display_name ?? p.username)
          .join(", ") || "Direct message";

  return (
    <div data-page="split" className="chat-shell flex flex-col">
      <header className="sticky top-0 z-20 -mx-4 border-b border-soil-800/5 bg-cream-50/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <BackLink
            href="/messages"
            label="Back to messages"
            className="lg:hidden"
          />
          <div className="min-w-0 flex-1">
            <ChatTitle>{title}</ChatTitle>
            {event && (
              <p className="text-xs text-soil-800/70">
                {formatEventDate(event.start_time, event.timezone)} ·{" "}
                {formatEventTime(event.start_time, event.timezone)}
              </p>
            )}
          </div>
          {event && (
            <Link
              href={`/events/${event.id}`}
              className="shrink-0 text-sm font-semibold text-spud-500 hover:underline"
            >
              Party
            </Link>
          )}
        </div>
      </header>

      <ChatRoom
        key={id}
        conversationId={id}
        initialMessages={messages}
        participants={participants}
        me={userId!}
        hiddenIds={[...blocked]}
      />
    </div>
  );
}
