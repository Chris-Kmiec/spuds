"use client";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import type { Message, Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SendHorizonal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

export function ChatRoom({
  conversationId,
  initialMessages,
  participants,
  me,
  hiddenIds = [],
}: {
  conversationId: string;
  initialMessages: Message[];
  participants: Profile[];
  me: string;
  /** people the viewer blocked or was blocked by: their messages are hidden */
  hiddenIds?: string[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const hidden = useMemo(() => new Set(hiddenIds), [hiddenIds]);
  const router = useRouter();
  // Sent or received since the page was loaded; a refresh brings the same
  // messages back in `initialMessages`.
  const [added, setAdded] = useState<Message[]>([]);
  const messages = useMemo(() => {
    const loaded = new Set(initialMessages.map((m) => m.id));
    return [...initialMessages, ...added.filter((m) => !loaded.has(m.id))]
      .filter((m) => !hidden.has(m.sender_id))
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  }, [initialMessages, added, hidden]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const people = useMemo(
    () => new Map(participants.map((p) => [p.id, p])),
    [participants]
  );

  // What's on screen, for the listener below (it runs outside React's
  // render, so it can't read state).
  const shown = useRef(messages);
  shown.current = messages;

  useEffect(() => {
    // The database broadcasts `message` with the new row's id on the
    // private topic `conversation:<id>` (migration 00053); only
    // participants can join. The text itself is fetched through
    // public.messages, so the usual row-level security decides who reads it.
    const add = (msg: Message) =>
      setAdded((prev) =>
        prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
      );
    const fetchMessage = async (id: string, attempt = 0) => {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (data) add(data as Message);
      // A blip on the network: one more try, a second later.
      else if (error && attempt === 0) setTimeout(() => fetchMessage(id, 1), 1000);
    };
    const channel = supabase
      .channel(`conversation:${conversationId}`, { config: { private: true } })
      .on("broadcast", { event: "message" }, ({ payload }) => {
        const id = (payload as { id?: string }).id;
        if (!id || shown.current.some((m) => m.id === id)) return;
        void fetchMessage(id);
      });
    // The join must carry the person's token (see notification-bell.tsx).
    let gone = false;
    void supabase.realtime.setAuth().then(() => {
      if (!gone) channel.subscribe();
    });

    return () => {
      gone = true;
      supabase.removeChannel(channel);
    };
  }, [supabase, conversationId]);

  // Open at the newest message; glide to the ones that come in after.
  // Goes by the last message, not the count: a full page of 200 stays 200.
  const newest = messages.at(-1)?.id;
  const opened = useRef(false);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: opened.current ? "smooth" : "instant",
    });
    opened.current = true;
  }, [newest]);

  // Keeps the previews in the chat list up to date.
  useEffect(() => {
    router.refresh();
  }, [router, added.length]);

  async function send() {
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    setSendError(null);
    setDraft("");

    const { data, error } = await supabase
      .from("messages")
      .insert({ conversation_id: conversationId, sender_id: me, content })
      .select()
      .single();

    if (!error && data) {
      setAdded((prev) =>
        prev.some((m) => m.id === data.id) ? prev : [...prev, data as Message]
      );
    } else if (error) {
      setDraft(content); // give the text back on failure
      setSendError(
        error.message.includes("can't message")
          ? "You can't message this person."
          : "Couldn't send. Try again."
      );
    }
    setSending(false);
  }

  return (
    <div className="chat-scroll flex flex-col">
      <div className="flex-1 overflow-y-auto overscroll-contain py-4 lg:-mx-4 lg:px-4">
        <div className="mx-auto max-w-3xl space-y-3">
          {messages.length === 0 && (
            <p className="pt-12 text-center text-sm text-soil-800/70">
              No messages yet. Say hi.
            </p>
          )}
          {messages.map((m, i) => {
            const mine = m.sender_id === me;
            const sender = people.get(m.sender_id);
            const showName =
              !mine && (i === 0 || messages[i - 1].sender_id !== m.sender_id);
            return (
              <div
                key={m.id}
                className={cn("flex gap-2", mine && "flex-row-reverse")}
              >
                {!mine && (
                  <Avatar
                    src={sender?.avatar_url}
                    name={sender?.display_name ?? sender?.username ?? "Player"}
                    size="sm"
                    className={cn(!showName && "invisible")}
                  />
                )}
                <div className={cn("max-w-[75%]", mine && "text-right")}>
                  {showName && (
                    <p className="mb-0.5 pl-1 text-xs font-semibold text-soil-800/70">
                      {sender?.display_name ?? sender?.username ?? "Player"}
                    </p>
                  )}
                  <div
                    className={cn(
                      "inline-block rounded-2xl px-4 py-2 text-sm",
                      mine
                        ? "rounded-br-md bg-spud-400 text-white"
                        : "rounded-bl-md bg-surface text-soil-800 shadow-sm"
                    )}
                  >
                    {m.content}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      </div>

      {sendError && (
        <p role="alert" className="mx-auto w-full max-w-3xl pt-2 text-sm font-semibold text-red-600">
          {sendError}
        </p>
      )}

      <div className="border-t border-soil-800/5 bg-cream-50 py-3 lg:-mx-4 lg:px-4">
        <div className="mx-auto flex max-w-3xl gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Message…"
            maxLength={4000}
          />
          <Button
            onClick={send}
            disabled={!draft.trim() || sending}
            aria-label="Send"
          >
            <SendHorizonal className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
