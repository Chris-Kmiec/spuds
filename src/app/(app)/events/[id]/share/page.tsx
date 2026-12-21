import { AddToCalendar } from "@/components/add-to-calendar";
import { Celebration } from "@/components/celebration";
import { InstallPrompt } from "@/components/install-prompt";
import { calendarLocation } from "@/lib/calendar";
import { ResetInviteLink } from "./reset-invite-link";
import { SharePanel } from "./share-panel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/data";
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
      "id, host_id, title, start_time, end_time, timezone, location_name, area, capacity, status, visibility, host:profiles!events_host_id_fkey(display_name, username), attendees:event_attendees(status, user_id)"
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
  // Invite-only: only the host invites. A guest still lands here for the
  // "You're in!" moment, but has no link to pass on.
  const inviteOnly = party.visibility === "invite";
  if (inviteOnly && !isHost && !justJoined) redirect(`/events/${id}`);
  let inviteCode: string | null = null;
  if (inviteOnly && isHost) {
    const { data } = await supabase
      .from("event_invites")
      .select("code")
      .eq("event_id", id)
      .maybeSingle();
    inviteCode = data?.code ?? null;
  }
  const partyHost = party.host as unknown as { display_name: string | null; username: string } | null;
  const partyHostName = partyHost?.display_name || partyHost?.username || "the host";

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  // Right after "You're in!" is when people want it in their calendar. The
  // address comes from a table only the host and going guests can read.
  let calendarParty = null;
  if (justJoined && party.status !== "cancelled") {
    const { data: place } = await supabase
      .from("event_locations")
      .select("address")
      .eq("event_id", id)
      .maybeSingle();
    const host = party.host as unknown as { display_name: string | null; username: string } | null;
    calendarParty = {
      id: party.id,
      title: party.title,
      start_time: party.start_time,
      end_time: party.end_time,
      location: calendarLocation(party.location_name, place?.address, party.area),
      hostName: host?.display_name || host?.username || null,
      url: `${origin}/events/${id}`,
    };
  }
  const going = attendees.filter((a) => a.status === "going").length;
  const heading = justPublished
    ? "Your party is live"
    : justJoined
      ? "You're in!"
      : isHost
        ? "Share your party"
        : "Invite your friends";
  const blurb = inviteOnly
    ? isHost
      ? "This party is invite-only. Only people who open your link can see it, and they'll need a Spuds account."
      : `This party is invite-only, so only ${partyHostName} can invite people. Your spot is saved.`
    : isHost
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
        <span className="text-sm font-semibold text-soil-800/70">
          {party.title}
        </span>
      </header>

      <div className="text-center">
        {(justPublished || justJoined) && <Celebration />}
        <h1 className="mt-3 font-display text-3xl font-extrabold">{heading}</h1>
        <p className="mx-auto mt-2 max-w-sm text-soil-800/70">{blurb}</p>
      </div>

      {calendarParty && (
        <Card className="p-4">
          <AddToCalendar party={calendarParty} />
        </Card>
      )}

      {inviteOnly ? (
        isHost && (
          <p className="rounded-2xl bg-cream-100 px-4 py-3 text-sm text-soil-800/70">
            When you paste the link, the preview only says &ldquo;Private party
            on Spuds&rdquo;. The details stay with the people you invite.
          </p>
        )
      ) : (
        <Card className="overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/events/${id}/share/preview`}
            alt="The preview card your link will show"
            width={1200}
            height={630}
            className="aspect-[1200/630] w-full bg-cream-200"
          />
          <p className="px-4 py-3 text-xs text-soil-800/70">
            What your friends see when you paste the link
          </p>
        </Card>
      )}

      {(!inviteOnly || isHost) && (
        <SharePanel
          // A reset link is a new invite: start the message afresh.
          key={inviteCode ?? "public"}
          title={party.title}
          pitch={invitePitch({ ...party, going }, isHost ? "host" : "guest")}
          url={`${origin}${partyInvitePath(id, profile?.username, inviteCode)}`}
        />
      )}

      {inviteOnly && isHost && <ResetInviteLink eventId={id} />}

      {(justPublished || justJoined) && <InstallPrompt />}

      <Link href={`/events/${id}`} className="block">
        <Button variant="ghost" className="w-full">
          {isHost ? "View your party" : "Back to the party"}
        </Button>
      </Link>
    </div>
  );
}
