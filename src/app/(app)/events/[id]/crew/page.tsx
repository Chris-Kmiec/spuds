import { CrewList, type Member } from "./crew-list";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { partyCrew, type CrewAttendee } from "@/lib/crew";
import { getBlockedIds, getCurrentProfile } from "@/lib/data";
import { partyEnd } from "@/lib/map-pins";
import { loadPresence, withPresence } from "@/lib/presence";
import { createClient } from "@/lib/supabase/server";
import { formatEventDate } from "@/lib/utils";
import { Star } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

export const metadata = { title: "Who did you play with?" };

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
  const supabase = await createClient();
  // The viewer, the party and its check-ins load together. Check-ins come
  // from party_presence() (migration 00048), which answers only the host
  // and going guests (the people this page is for), so asking before the
  // checks below gives nobody anything extra.
  const [{ userId }, { data: party }, presence] = await Promise.all([
    getCurrentProfile(),
    supabase
      .from("events")
      .select(
        "id, host_id, title, start_time, end_time, timezone, status, attendees:event_attendees(user_id, status)"
      )
      .eq("id", id)
      .maybeSingle(),
    loadPresence(supabase, [id]),
  ]);
  if (!userId) redirect(`/login?next=${encodeURIComponent(`/events/${id}/crew`)}`);
  if (!party) notFound();

  const crew = partyCrew(
    {
      host_id: party.host_id,
      attendees: withPresence(party.id, party.attendees as CrewAttendee[], presence),
    },
    userId
  );
  // People on either side of a block don't see each other here either.
  const blocked = await getBlockedIds();
  const others = crew.others.filter((pid) => !blocked.has(pid));
  const started = new Date(party.start_time) <= new Date();
  const ended = partyEnd(party) < Date.now();

  const header = (
    <PageHeader
      title="Who did you play with?"
      back={{ href: `/events/${id}`, label: "Back to the party" }}
      meta={`${party.title} · ${formatEventDate(party.start_time, party.timezone)}`}
    />
  );

  if (!crew.isMember || !started || party.status === "cancelled") {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState
          title={
            !started
              ? "This opens once the party starts."
              : "This is for people who were at the party."
          }
          action={
            <Link href={`/events/${id}`} className="font-semibold text-spud-500">
              Back to the party
            </Link>
          }
        />
      </div>
    );
  }

  const [{ data: people }, { data: follows }, { data: myReview }] =
    await Promise.all([
      others.length
        ? supabase
            .from("profiles")
            .select("id, username, display_name, avatar_url")
            .in("id", others)
        : Promise.resolve({ data: [] as Member[] }),
      others.length
        ? supabase
            .from("follows")
            .select("following_id")
            .eq("follower_id", userId)
            .in("following_id", others)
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
  const members = others
    .map((pid) => byId.get(pid))
    .filter((m): m is Member => Boolean(m));

  const isHost = party.host_id === userId;
  const canReview = ended && !isHost && !myReview;

  return (
    <div className="space-y-6">
      {header}

      {members.length === 0 ? (
        <EmptyState title="Just you this time">Nobody else was there.</EmptyState>
      ) : (
        <>
          <p className="text-sm text-soil-800/70">
            {crew.basis === "checked_in"
              ? "Everyone who was checked in."
              : "Everyone who was confirmed for this party."}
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
          <Card className="flex items-center gap-3 p-4 transition-colors hover:bg-cream-50">
            <div className="rounded-xl bg-soil-800/5 p-2.5">
              <Star className="size-5 text-soil-800/70" />
            </div>
            <p className="font-semibold">Review the party</p>
          </Card>
        </Link>
      )}
    </div>
  );
}
