import { Mascot } from "@/components/brand";
import { CrewList } from "./crew-list";
import { Card } from "@/components/ui/card";
import { partyCrew, type CrewAttendee } from "@/lib/crew";
import { getCurrentProfile } from "@/lib/data";
import { loadPresence, withPresence } from "@/lib/presence";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { formatEventDate } from "@/lib/utils";
import { ArrowLeft, Star } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

export const metadata = { title: "Who did you play with?" };

type Member = Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;

/**
 * After-party connect: the people you were at a party with, one tap to
 * follow. Reached from the morning-after notification and from the party
 * page once it has started.
 */
export default async function PartyCrewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId } = await getCurrentProfile();
  if (!userId) redirect(`/login?next=${encodeURIComponent(`/events/${id}/crew`)}`);

  const supabase = await createClient();
  const { data: party } = await supabase
    .from("events")
    .select(
      "id, host_id, title, start_time, end_time, timezone, status, attendees:event_attendees(user_id, status)"
    )
    .eq("id", id)
    .maybeSingle();
  if (!party) notFound();

  // Check-ins come from party_presence() (migration 00048), which answers
  // only the host and going guests: the people this page is for.
  const presence = await loadPresence(supabase, [party.id]);
  const crew = partyCrew(
    {
      host_id: party.host_id,
      attendees: withPresence(party.id, party.attendees as CrewAttendee[], presence),
    },
    userId
  );
  const started = new Date(party.start_time) <= new Date();
  const ended = new Date(party.end_time ?? party.start_time) < new Date();

  const header = (
    <header className="flex items-center gap-3 pt-2">
      <Link
        href={`/events/${id}`}
        className="rounded-full bg-surface p-2 shadow-sm"
        aria-label="Back to the party"
      >
        <ArrowLeft className="size-5" />
      </Link>
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-extrabold">
          Who did you play with?
        </h1>
        <p className="truncate text-sm text-soil-800/70">
          {party.title} · {formatEventDate(party.start_time, party.timezone)}
        </p>
      </div>
    </header>
  );

  if (!crew.isMember || !started || party.status === "cancelled") {
    return (
      <div className="space-y-6">
        {header}
        <Card className="p-8 text-center text-soil-800/70">
          <Mascot className="mx-auto size-16" />
          <p className="mt-2 font-semibold">
            {!started
              ? "This opens once the party starts."
              : "This is for people who were at the party."}
          </p>
          <p className="mt-1 text-sm">
            <Link href={`/events/${id}`} className="font-semibold text-spud-500">
              Back to the party
            </Link>
          </p>
        </Card>
      </div>
    );
  }

  const [{ data: people }, { data: follows }, { data: myReview }] =
    await Promise.all([
      crew.others.length
        ? supabase
            .from("profiles")
            .select("id, username, display_name, avatar_url")
            .in("id", crew.others)
        : Promise.resolve({ data: [] as Member[] }),
      crew.others.length
        ? supabase
            .from("follows")
            .select("following_id")
            .eq("follower_id", userId)
            .in("following_id", crew.others)
        : Promise.resolve({ data: [] as { following_id: string }[] }),
      supabase
        .from("reviews")
        .select("id")
        .eq("event_id", id)
        .eq("reviewer_id", userId)
        .maybeSingle(),
    ]);

  // Keep the crew order (host first), whatever order the query returned.
  const byId = new Map(((people ?? []) as Member[]).map((p) => [p.id, p]));
  const members = crew.others
    .map((pid) => byId.get(pid))
    .filter((m): m is Member => Boolean(m));

  const isHost = party.host_id === userId;
  const canReview = ended && !isHost && !myReview;

  return (
    <div className="space-y-6">
      {header}

      {members.length === 0 ? (
        <Card className="p-8 text-center text-soil-800/70">
          <div className="text-3xl">🎮</div>
          <p className="mt-2 font-semibold">Just you this time.</p>
          <p className="mt-1 text-sm">Nobody else was there.</p>
        </Card>
      ) : (
        <>
          <p className="text-sm text-soil-800/70">
            {crew.basis === "checked_in"
              ? "Everyone who was checked in."
              : "Everyone who was confirmed for this party."}{" "}
            Follow them to see where they&apos;re playing next.
          </p>
          <CrewList
            members={members}
            hostId={party.host_id}
            initiallyFollowing={(follows ?? []).map((f) => f.following_id)}
          />
        </>
      )}

      {canReview && (
        <Link href={`/events/${id}#review`} className="block">
          <Card className="flex items-center gap-3 p-4 hover:ring-2 hover:ring-spud-400">
            <div className="rounded-xl bg-soil-800/5 p-2.5">
              <Star className="size-5 text-soil-800/70" />
            </div>
            <div>
              <p className="font-semibold">How was the party?</p>
              <p className="text-xs text-soil-800/70">
                A quick review helps the host and the next guests.
              </p>
            </div>
          </Card>
        </Link>
      )}
    </div>
  );
}
