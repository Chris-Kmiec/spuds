import { Mascot } from "@/components/brand";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/data";
import { ATTENDEE_COLUMNS, loadPresence, withPresence } from "@/lib/presence";
import { createClient } from "@/lib/supabase/server";
import { statusLabel, type HostedEvent } from "./status";
import { formatPercent, hostAnalytics } from "@/lib/host-analytics";
import { attendanceStats, isCheckInOpen } from "@/lib/attendance";
import { formatEventDate, formatEventTime } from "@/lib/utils";
import { ArrowLeft, ChevronRight, Star } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "Host dashboard" };


export default async function HostDashboardPage() {
  const supabase = await createClient();
  const { userId } = await getCurrentProfile();

  const [{ data: eventsData }, { data: stats }, { data: viewRows }] =
    await Promise.all([
      supabase
        .from("events")
        .select(
          `*, attendees:event_attendees(${ATTENDEE_COLUMNS}, profile:profiles(*)), series:party_series(frequency, active)`
        )
        .eq("host_id", userId!)
        .order("start_time", { ascending: false }),
      supabase
        .from("host_stats")
        .select("*")
        .eq("host_id", userId!)
        .maybeSingle(),
      supabase.rpc("host_party_views"),
    ]);

  const loaded = (eventsData ?? []) as unknown as HostedEvent[];
  // Check-ins come from party_presence() (migration 00048).
  const presence = await loadPresence(
    supabase,
    loaded.map((e) => e.id),
  );
  const events: HostedEvent[] = loaded.map((e) => ({
    ...e,
    attendees: withPresence(e.id, e.attendees, presence),
  }));
  const upcoming = events.filter(
    (e) => e.status === "published" && new Date(e.start_time) > new Date(),
  );
  const past = events.filter(
    (e) => e.status === "completed" || new Date(e.start_time) <= new Date(),
  );

  const views = new Map<string, number>(
    ((viewRows ?? []) as { event_id: string; viewers: number }[]).map((r) => [
      r.event_id,
      Number(r.viewers),
    ]),
  );
  const totals = hostAnalytics(events, views);
  const attendance = attendanceStats(events);

  const avgRating = Number(stats?.avg_rating ?? 0);
  const reviewCount = Number(stats?.review_count ?? 0);

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3 pt-2">
        <Link
          href="/profile"
          className="rounded-full bg-surface p-2 shadow-sm"
          aria-label="Back"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div>
          <h1 className="font-display text-2xl font-extrabold">Host dashboard</h1>
          <p className="text-sm text-soil-800/70">
            Your parties, your people, your numbers.
          </p>
        </div>
      </header>

      {/* stats: only the ones that have something to say yet */}
      <Stats
        items={[
          {
            label: "Views",
            value: totals.viewers > 0 ? String(totals.viewers) : null,
            hint: "People who opened your parties",
            pending: "Views",
          },
          {
            label: "RSVP rate",
            value: totals.rsvpRate !== null ? formatPercent(totals.rsvpRate) : null,
            hint: `${totals.rsvps} RSVPs across ${events.length} ${events.length === 1 ? "party" : "parties"}`,
            pending: "RSVP rate",
          },
          {
            label: "Attendance",
            value: attendance.rate !== null ? formatPercent(attendance.rate) : null,
            hint: `${attendance.showedUp} of ${attendance.expected} guests showed up`,
            pending: "Attendance (check guests in at your next party)",
          },
          {
            label: "Repeat guests",
            value:
              totals.guests > 0 && totals.repeatRate !== null
                ? formatPercent(totals.repeatRate)
                : null,
            hint: `${totals.repeatGuests} of ${totals.guests} came back`,
            pending: "Repeat guests",
          },
          {
            label: "Rating",
            value: reviewCount > 0 ? `${avgRating.toFixed(1)} ★` : null,
            hint: `${reviewCount} ${reviewCount === 1 ? "review" : "reviews"}`,
            pending: "Rating",
          },
        ]}
      />

      <Section title="Upcoming" events={upcoming} />
      <Section title="Past" events={past} />
      {past.length > 0 && (
        <p className="flex items-center gap-1 px-1 text-xs text-soil-800/70">
          <Star className="size-3.5" /> Guests can review you after parties end.
          Reviews make up your host rating.
        </p>
      )}

      {events.length === 0 && (
        <Card className="p-8 text-center text-soil-800/70">
          <Mascot className="mx-auto size-16" />
          <p className="mt-2 font-semibold">You haven&apos;t hosted yet.</p>
          <p className="mt-1 text-sm">
            <Link href="/create" className="font-semibold text-spud-500">
              Create your first party
            </Link>{" "}
            — hosts are how scenes get started.
          </p>
        </Card>
      )}
    </div>
  );
}

type Stat = {
  label: string;
  value: string | null;
  hint: string;
  pending: string;
};

/** A compact row of the numbers that exist, plus one quiet line naming the
 *  ones still to come, so a new host doesn't stare at a grid of zeros. */
function Stats({ items }: { items: Stat[] }) {
  const ready = items.filter((i) => i.value !== null);
  const pending = items.filter((i) => i.value === null);
  return (
    <section className="space-y-2">
      {ready.length > 0 && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-card bg-surface p-5 sm:grid-cols-3">
          {ready.map((i) => (
            <div key={i.label}>
              <p className="text-xs font-medium text-soil-800/70">{i.label}</p>
              <p className="mt-0.5 font-display text-2xl font-extrabold tabular-nums">
                {i.value}
              </p>
              <p className="text-xs text-soil-800/70">{i.hint}</p>
            </div>
          ))}
        </div>
      )}
      {pending.length > 0 && (
        <p className="px-1 text-xs text-soil-800/70">
          {ready.length === 0 ? "Your numbers show up here as guests RSVP. " : "Still to come: "}
          {ready.length === 0 ? null : pending.map((i) => i.pending).join(", ") + "."}
        </p>
      )}
    </section>
  );
}

function Section({
  title,
  events,
}: {
  title: string;
  events: HostedEvent[];
}) {
  if (events.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 font-display text-lg font-bold">{title}</h2>
      <ul className="divide-y divide-soil-800/10 overflow-hidden rounded-card bg-surface">
        {events.map((e) => {
          const going = e.attendees.filter((a) => a.status === "going");
          const full = Math.min(100, (going.length / e.capacity) * 100);
          const checkIn =
            going.length > 0 &&
            e.status !== "cancelled" &&
            isCheckInOpen(e.start_time, e.end_time);
          const label = statusLabel(e);
          const requests = e.attendees.filter((a) => a.status === "requested").length;
          return (
            <li key={e.id}>
              <Link
                href={`/profile/hosting/${e.id}`}
                prefetch={false}
                className="flex items-center gap-4 p-4 transition-colors hover:bg-soil-800/[0.03]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-semibold">{e.title}</p>
                    {label !== "Live" && (
                      <Badge
                        tone={label === "Happening now" ? "positive" : "neutral"}
                        className="shrink-0"
                      >
                        {label}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-soil-800/70">
                    {formatEventDate(e.start_time, e.timezone)} ·{" "}
                    {formatEventTime(e.start_time, e.timezone)}
                  </p>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-soil-800/10">
                      <div
                        className="h-full rounded-full bg-sprout-600"
                        style={{ width: `${full}%` }}
                      />
                    </div>
                    <span className="text-xs font-medium tabular-nums text-soil-800/70">
                      {going.length} of {e.capacity} going
                    </span>
                  </div>
                </div>
                {checkIn ? (
                  <span className="shrink-0 rounded-full bg-spud-400 px-3 py-1 text-xs font-semibold text-white">
                    Who&apos;s here
                  </span>
                ) : requests > 0 && label === "Live" ? (
                  <span className="shrink-0 rounded-full bg-spud-400 px-3 py-1 text-xs font-semibold text-white">
                    {requests} {requests === 1 ? "request" : "requests"}
                  </span>
                ) : null}
                <ChevronRight className="size-5 shrink-0 text-soil-800/40" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
