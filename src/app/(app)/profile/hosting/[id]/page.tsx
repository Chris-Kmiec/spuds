import { CancelEventButton } from "../cancel-button";
import { CheckInList } from "../check-in-list";
import { RepeatControl } from "../repeat-control";
import { RequestList } from "../request-list";
import { statusLabel, type HostedEvent } from "../status";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/data";
import { formatPercent, rsvpCount, rsvpRate } from "@/lib/host-analytics";
import { isCheckInOpen } from "@/lib/attendance";
import { createClient } from "@/lib/supabase/server";
import { formatEventDate, formatEventTime } from "@/lib/utils";
import { ArrowLeft, Check, ExternalLink, Pencil, UserPlus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

export const metadata = { title: "Manage party" };

/** Everything a host does with one party: guests, check-in, repeat, edit. */
export default async function ManagePartyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { userId } = await getCurrentProfile();

  const [{ data }, { data: viewRows }] = await Promise.all([
    supabase
      .from("events")
      .select(
        "*, attendees:event_attendees(*, profile:profiles(*)), series:party_series(frequency, active)"
      )
      .eq("id", id)
      .eq("host_id", userId!)
      .maybeSingle(),
    supabase.rpc("host_party_views"),
  ]);
  const e = data as unknown as HostedEvent | null;
  if (!e) notFound();

  // Guests' notes to the host are private (rsvp_notes, migration 00035):
  // only the guest and the host can read them. Falls back to the old
  // column so this works on either side of that migration.
  const { data: noteRows } = await supabase
    .from("rsvp_notes")
    .select("user_id, message")
    .eq("event_id", e.id);
  const notes = new Map(
    ((noteRows ?? []) as { user_id: string; message: string }[]).map((n) => [
      n.user_id,
      n.message,
    ])
  );
  for (const a of e.attendees) a.message = notes.get(a.user_id) ?? a.message;

  const viewers =
    ((viewRows ?? []) as { event_id: string; viewers: number }[]).find(
      (r) => r.event_id === e.id
    )?.viewers ?? 0;
  const going = e.attendees.filter((a) => a.status === "going");
  const waitlist = e.attendees.filter((a) => a.status === "waitlist");
  const requested = e.attendees
    .filter((a) => a.status === "requested")
    .sort((a, b) => a.joined_at.localeCompare(b.joined_at));

  // Attendance history helps the host decide: check-ins are host-confirmed.
  const attendedCounts = new Map<string, number>();
  if (requested.length > 0) {
    const { data: rows } = await supabase
      .from("event_attendees")
      .select("user_id")
      .in(
        "user_id",
        requested.map((r) => r.user_id)
      )
      .not("checked_in_at", "is", null);
    for (const row of (rows ?? []) as { user_id: string }[])
      attendedCounts.set(row.user_id, (attendedCounts.get(row.user_id) ?? 0) + 1);
  }
  const rate = rsvpRate(rsvpCount(e.attendees), Number(viewers));
  const label = statusLabel(e);
  const upcoming = label === "Live";
  const checkIn =
    going.length > 0 &&
    e.status !== "cancelled" &&
    isCheckInOpen(e.start_time, e.end_time);
  const full = Math.min(100, (going.length / e.capacity) * 100);

  return (
    <div className="space-y-8">
      <header className="flex items-start gap-3 pt-2">
        <Link
          href="/profile/hosting"
          className="rounded-full bg-surface p-2 shadow-sm"
          aria-label="Back to host dashboard"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-extrabold tracking-tight">
            {e.title}
          </h1>
          <p className="text-sm text-soil-800/70">
            {formatEventDate(e.start_time, e.timezone)} ·{" "}
            {formatEventTime(e.start_time, e.timezone)}
          </p>
        </div>
        <Badge tone={label === "Live" || label === "Happening now" ? "positive" : "neutral"}>
          {label}
        </Badge>
      </header>

      {/* numbers */}
      <section className="grid grid-cols-3 gap-4 rounded-card bg-surface p-5">
        <Stat label="Going" value={`${going.length}/${e.capacity}`} />
        <Stat label="Views" value={String(viewers)} />
        <Stat label="RSVP'd" value={rate !== null ? formatPercent(rate) : "–"} />
        <div className="col-span-3">
          <div className="h-2 overflow-hidden rounded-full bg-soil-800/10">
            <div
              className="h-full rounded-full bg-sprout-600"
              style={{ width: `${full}%` }}
            />
          </div>
          {waitlist.length > 0 && (
            <p className="mt-2 text-xs text-soil-800/70">
              {waitlist.length} on the waitlist
            </p>
          )}
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link href={`/events/${e.id}`}>
          <Button variant="outline" size="sm">
            <ExternalLink className="size-4" /> View party page
          </Button>
        </Link>
        {upcoming && (
          <Link href={`/events/${e.id}/share`}>
            <Button size="sm">
              <UserPlus className="size-4" /> Invite people
            </Button>
          </Link>
        )}
      </div>

      {requested.length > 0 && (upcoming || label === "Happening now") && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold">
            Requests to join ({requested.length})
          </h2>
          <RequestList
            eventId={e.id}
            requests={requested.map((r) => ({
              ...r,
              partiesAttended: attendedCounts.get(r.user_id) ?? 0,
            }))}
          />
        </section>
      )}

      {/* guests */}
      <section>
        <h2 className="mb-3 font-display text-lg font-bold">
          {checkIn ? "Check guests in" : `Guests (${going.length})`}
        </h2>
        {checkIn ? (
          <CheckInList guests={going} />
        ) : going.length === 0 ? (
          <p className="text-sm text-soil-800/70">
            No one yet. Sharing the link is the fastest way to fill a party.
          </p>
        ) : (
          <ul className="divide-y divide-soil-800/10 rounded-card bg-surface">
            {going.map((a) => (
              <li key={a.id} className="flex items-center gap-3 p-3 text-sm">
                <Avatar
                  src={a.profile.avatar_url}
                  name={a.profile.display_name ?? a.profile.username}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {a.profile.display_name ?? a.profile.username}
                    {a.guests > 0 && (
                      <span className="font-normal text-soil-800/70"> +{a.guests}</span>
                    )}
                  </p>
                  {a.message && (
                    <p className="truncate text-soil-800/70">“{a.message}”</p>
                  )}
                </div>
                {a.checked_in_at && (
                  <span className="flex items-center gap-1 text-xs font-semibold text-sprout-600">
                    <Check className="size-4" /> Came
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {upcoming && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold">Repeats</h2>
          <RepeatControl
            eventId={e.id}
            startTime={e.start_time}
            timezone={e.timezone}
            current={e.series?.active ? e.series.frequency : null}
          />
        </section>
      )}

      {upcoming && (
        <section className="flex items-center gap-2 border-t border-soil-800/10 pt-6">
          <Link href={`/events/${e.id}/edit`}>
            <Button variant="outline" size="sm">
              <Pencil className="size-4" /> Edit party
            </Button>
          </Link>
          <CancelEventButton eventId={e.id} />
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-soil-800/70">{label}</p>
      <p className="font-display text-xl font-extrabold tabular-nums">{value}</p>
    </div>
  );
}
