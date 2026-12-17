import { ArrivalNoteEditor, NowPlayingControl, OnMyWayButtons } from "./live-controls";
import { AutoRefresh } from "./auto-refresh";
import { CheckInList } from "../../../profile/hosting/check-in-list";
import { Mascot } from "@/components/brand";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/data";
import { directionsUrl, isPartyModeOpen, livePhase } from "@/lib/live";
import { createClient } from "@/lib/supabase/server";
import type { Attendee, EventRow, Message, PartyLocation, Profile } from "@/lib/types";
import { cn, formatEventTime, timeAgo } from "@/lib/utils";
import { ArrowLeft, DoorOpen, Gamepad2, MapPin, MessageCircle, Navigation } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

export const metadata = { title: "Party mode" };

type Guest = Attendee & { profile: Profile };
type ChatLine = Omit<Message, "sender"> & { sender: Pick<Profile, "id" | "username" | "display_name" | "avatar_url"> | null };

/**
 * Party mode: the screen for the evening itself. For the host and confirmed
 * guests, from an hour before the start to two hours after the end.
 * Getting there (address, directions, the host's door note), what's on now,
 * who's here, and the party chat, on one screen.
 */
export default async function PartyModePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId } = await getCurrentProfile();
  if (!userId) redirect(`/login?next=${encodeURIComponent(`/events/${id}/live`)}`);

  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select("*, attendees:event_attendees(*, profile:profiles(*))")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const event = data as EventRow & { attendees: Guest[] };

  const isHost = event.host_id === userId;
  const me = event.attendees.find((a) => a.user_id === userId);
  // Party mode is for the people who are actually coming.
  if (!isHost && me?.status !== "going") redirect(`/events/${id}`);

  const back = (
    <Link
      href={`/events/${id}`}
      className="rounded-full bg-surface p-2 shadow-sm"
      aria-label="Back to the party"
    >
      <ArrowLeft className="size-5" />
    </Link>
  );

  if (event.status === "cancelled" || !isPartyModeOpen(event.start_time, event.end_time)) {
    const notYet = new Date(event.start_time) > new Date();
    return (
      <div className="space-y-6 pt-2">
        <header className="flex items-center gap-3">
          {back}
          <h1 className="font-display text-2xl font-extrabold">Party mode</h1>
        </header>
        <div className="flex flex-col items-center px-6 py-10 text-center">
          <Mascot className="size-16" />
          <p className="mt-4 font-semibold">
            {event.status === "cancelled"
              ? "This party was cancelled."
              : notYet
                ? "Party mode opens an hour before the party."
                : "This party has wrapped up."}
          </p>
          <p className="mt-1 text-sm text-soil-800/60">
            {notYet && event.status !== "cancelled"
              ? "Directions, the door note, who's here and the chat, all in one place."
              : "Catch the people you played with on the party page."}
          </p>
        </div>
      </div>
    );
  }

  const [{ data: location }, { data: convo }] = await Promise.all([
    // select("*") so this page still works before migration 00021 adds arrival_note.
    supabase.from("event_locations").select("*").eq("event_id", id).maybeSingle(),
    supabase.from("conversations").select("id").eq("event_id", id).maybeSingle(),
  ]);
  const loc = location as PartyLocation | null;
  const { data: chatRows } = convo
    ? await supabase
        .from("messages")
        .select("*, sender:profiles(id, username, display_name, avatar_url)")
        .eq("conversation_id", convo.id)
        .order("created_at", { ascending: false })
        .limit(4)
    : { data: [] };
  const chat = ((chatRows ?? []) as unknown as ChatLine[]).reverse();

  const going = event.attendees.filter((a) => a.status === "going");
  const here = going.filter((a) => a.checked_in_at);
  const coming = going.filter((a) => !a.checked_in_at);
  const { phase, label } = livePhase(event.start_time, event.end_time);
  const nowPlaying = event.now_playing ?? null;

  return (
    <div className="space-y-8 pb-10 pt-2">
      <AutoRefresh />
      <header className="flex items-center gap-3">
        {back}
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-spud-500">
            {phase === "live" && (
              <span className="relative flex size-2.5" aria-hidden>
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-spud-400 opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-spud-400" />
              </span>
            )}
            {label}
            {phase === "live" && event.end_time && (
              <span className="font-normal text-soil-800/60">
                · until {formatEventTime(event.end_time, event.timezone)}
              </span>
            )}
          </p>
          <h1 className="truncate font-display text-2xl font-extrabold">{event.title}</h1>
        </div>
      </header>

      {/* getting there */}
      <section aria-labelledby="getting-there">
        <h2 id="getting-there" className="font-display text-lg font-bold">
          Getting there
        </h2>
        <div className="mt-3 space-y-3">
          <p className="flex gap-3">
            <MapPin className="mt-0.5 size-5 shrink-0 text-soil-800/50" />
            <span>
              <span className="block font-semibold">{event.location_name ?? "The party"}</span>
              <span className="text-sm text-soil-800/70">
                {loc?.address ?? event.area ?? "The host hasn't added an address."}
              </span>
            </span>
          </p>
          {loc?.address && (
            <a href={directionsUrl(loc.address)} target="_blank" rel="noopener noreferrer" className="block">
              <Button variant="outline" className="w-full">
                <Navigation className="size-4" /> Directions
              </Button>
            </a>
          )}
          <div className="flex gap-3 rounded-2xl bg-spud-50 p-4">
            <DoorOpen className="mt-0.5 size-5 shrink-0 text-spud-500" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">How to get in</p>
              {isHost ? (
                <ArrivalNoteEditor eventId={id} note={loc?.arrival_note ?? null} />
              ) : (
                <p className="mt-0.5 whitespace-pre-line text-sm text-soil-800/80">
                  {loc?.arrival_note ?? "Nothing special. Just show up and say hi."}
                </p>
              )}
            </div>
          </div>
          {!isHost && phase !== "wrapped" && !me?.checked_in_at && (
            <OnMyWayButtons eventId={id} />
          )}
        </div>
      </section>

      {/* now playing */}
      <section aria-labelledby="now-playing" className="border-t border-soil-800/10 pt-8">
        <h2 id="now-playing" className="font-display text-lg font-bold">
          Now playing
        </h2>
        <div className="mt-3 flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-800">
            <Gamepad2 className="size-5" />
          </span>
          <div className="min-w-0">
            <p className={cn("truncate font-display text-xl font-extrabold", !nowPlaying && "text-soil-800/40")}>
              {nowPlaying ?? "Nothing yet"}
            </p>
            {nowPlaying && event.now_playing_at && (
              <p className="text-sm text-soil-800/60">since {timeAgo(event.now_playing_at)}</p>
            )}
          </div>
        </div>
        {isHost && <NowPlayingControl eventId={id} games={event.games ?? []} current={nowPlaying} />}
      </section>

      {/* who's here */}
      <section aria-labelledby="whos-here" className="border-t border-soil-800/10 pt-8">
        <h2 id="whos-here" className="font-display text-lg font-bold">
          {isHost ? (
            "Who's here"
          ) : (
            <>
              Here now <span className="text-soil-800/50">· {here.length} of {going.length}</span>
            </>
          )}
        </h2>
        {isHost ? (
          <div className="mt-3">
            <CheckInList guests={going} />
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            <Faces people={here} empty="Nobody's checked in yet. The host checks people in as they arrive." />
            {coming.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold text-soil-800/60">On the way</p>
                <Faces people={coming} muted />
              </div>
            )}
          </div>
        )}
      </section>

      {/* chat */}
      {convo && (
        <section aria-labelledby="party-chat" className="border-t border-soil-800/10 pt-8">
          <h2 id="party-chat" className="font-display text-lg font-bold">
            Party chat
          </h2>
          {chat.length > 0 ? (
            <ul className="mt-3 space-y-3">
              {chat.map((m) => {
                const name = m.sender?.display_name ?? m.sender?.username ?? "Someone";
                return (
                  <li key={m.id} className="flex gap-3">
                    <Avatar src={m.sender?.avatar_url ?? null} name={name} size="sm" />
                    <p className="min-w-0 text-sm">
                      <span className="font-semibold">{m.sender_id === userId ? "You" : name}</span>{" "}
                      <span className="text-soil-800/50">· {timeAgo(m.created_at)}</span>
                      <span className="block break-words text-soil-800/80">{m.content}</span>
                    </p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-soil-800/60">Quiet so far. Say hi.</p>
          )}
          <Link href={`/messages/${convo.id}`} className="mt-4 block">
            <Button variant="outline" className="w-full">
              <MessageCircle className="size-4" /> Open party chat
            </Button>
          </Link>
        </section>
      )}
    </div>
  );
}

function Faces({
  people,
  muted,
  empty,
}: {
  people: Guest[];
  muted?: boolean;
  empty?: string;
}) {
  if (people.length === 0) return empty ? <p className="text-sm text-soil-800/60">{empty}</p> : null;
  return (
    <ul className="flex flex-wrap gap-3">
      {people.map((a) => {
        const name = a.profile?.display_name ?? a.profile?.username ?? "Guest";
        return (
          <li key={a.id}>
            <Link
              href={`/profile/${a.profile?.username}`}
              className={cn("flex w-16 flex-col items-center gap-1 text-center", muted && "opacity-60")}
            >
              <Avatar src={a.profile?.avatar_url ?? null} name={name} />
              <span className="w-full truncate text-xs font-medium">{name.split(" ")[0]}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
