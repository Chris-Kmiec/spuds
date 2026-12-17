import { Celebration } from "@/components/celebration";
import { AddToCalendar } from "@/components/add-to-calendar";
import { googleCalendarUrl } from "@/lib/calendar";
import { SharePanel } from "./share-panel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getCurrentProfile, getPartyLocation } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { invitePitch, partyInvitePath } from "@/lib/utils";
import { ArrowLeft } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

export const metadata = { title: "Share this party" };

/**
 * Where a host lands right after publishing, and a guest right after they
 * RSVP; both can come back any time. Parties fill when people post them in
 * Discord and group chats, so these are the moments to make that one tap.
 */
export default async function SharePartyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string; rsvp?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { userId, profile } = await getCurrentProfile();

  const supabase = await createClient();
  const { data: party } = await supabase
    .from("events")
    .select(
      "id, host_id, title, description, start_time, end_time, timezone, location_name, area, capacity, attendees:event_attendees(status, user_id)"
    )
    .eq("id", id)
    .maybeSingle();
  if (!party) notFound();
  const attendees = party.attendees as { status: string; user_id: string }[];
  const isHost = party.host_id === userId;
  const mine = attendees.find((a) => a.user_id === userId)?.status;
  // Hosts, and guests who are going or waitlisted, can invite people.
  if (!isHost && mine !== "going" && mine !== "waitlist")
    redirect(`/events/${id}`);
  const justPublished = isHost && query.new === "1";
  const justJoined = !isHost && query.rsvp === "1" && mine === "going";

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const going = attendees.filter((a) => a.status === "going").length;
  const heading = justPublished
    ? "Your party is live"
    : justJoined
      ? "You're in!"
      : isHost
        ? "Share your party"
        : "Invite your friends";
  const blurb = isHost
    ? "Parties fill up when hosts share them. Send the invite to everyone you'd want there."
    : "Parties are better with your people. Send this to whoever you'd want there.";

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-3 pt-2">
        <Link
          href={`/events/${id}`}
          className="rounded-full bg-surface p-2 shadow-sm"
          aria-label="Back to party"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <span className="text-sm font-semibold text-soil-800/60">
          {party.title}
        </span>
      </header>

      <div className="text-center">
        {(justPublished || justJoined) && <Celebration />}
        <h1 className="mt-3 font-display text-3xl font-extrabold">{heading}</h1>
        <p className="mx-auto mt-2 max-w-sm text-soil-800/60">{blurb}</p>
      </div>

      <Card className="overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/events/${id}/share/preview`}
          alt="The preview card your link will show"
          width={1200}
          height={630}
          className="aspect-[1200/630] w-full bg-cream-200"
        />
        <p className="px-4 py-3 text-xs text-soil-800/50">
          What your friends see when you paste the link
        </p>
      </Card>

      <SharePanel
        title={party.title}
        pitch={invitePitch({ ...party, going }, isHost ? "host" : "guest")}
        url={`${origin}${partyInvitePath(id, profile?.username)}`}
      />

      {justJoined && (
        <AddToCalendar
          full
          eventId={id}
          googleUrl={googleCalendarUrl({
            ...party,
            place: (await getPartyLocation(id))?.address ?? party.area,
          })}
        />
      )}

      <Link href={`/events/${id}`} className="block">
        <Button variant="ghost" className="w-full">
          {isHost ? "View your party" : "Back to the party"}
        </Button>
      </Link>
    </div>
  );
}
