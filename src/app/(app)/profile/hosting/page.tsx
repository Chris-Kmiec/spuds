import { CancelEventButton } from "./cancel-button";
import { CheckInList } from "./check-in-list";
import { RepeatControl } from "./repeat-control";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { Attendee, EventRow, PartySeries, Profile } from "@/lib/types";
import {
  formatPercent,
  hostAnalytics,
  rsvpCount,
  rsvpRate,
} from "@/lib/host-analytics";
import { attendanceStats, isCheckInOpen } from "@/lib/attendance";
import { formatEventDate, formatEventTime } from "@/lib/utils";
import { ArrowLeft, Check, Eye, Pencil, Star } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "Host dashboard" };

type HostedEvent = EventRow & {
  attendees: (Attendee & { profile: Profile })[];
  series: PartySeries | null;
};

export default async function HostDashboardPage() {
  const supabase = await createClient();
  const { userId } = await getCurrentProfile();

  const [{ data: eventsData }, { data: stats }, { data: viewRows }] =
    await Promise.all([
      supabase
        .from("events")
        .select(
          "*, attendees:event_attendees(*, profile:profiles(*)), series:party_series(frequency, active)"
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

  const events = (eventsData ?? []) as unknown as HostedEvent[];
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
          className="rounded-full bg-white p-2 shadow-sm"
          aria-label="Back"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div>
          <h1 className="font-display text-2xl font-black">Host dashboard</h1>
          <p className="text-sm text-soil-800/60">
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

      <Section title="Upcoming" events={upcoming} views={views} showManage />
      <Section title="Past & completed" events={past} views={views} />

      {events.length === 0 && (
        <Card className="p-8 text-center text-soil-800/60">
          <div className="text-3xl">🎪</div>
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
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-card bg-white p-5 sm:grid-cols-3">
          {ready.map((i) => (
            <div key={i.label}>
              <p className="text-xs font-medium text-soil-800/60">{i.label}</p>
              <p className="mt-0.5 font-display text-2xl font-extrabold tabular-nums">
                {i.value}
              </p>
              <p className="text-xs text-soil-800/60">{i.hint}</p>
            </div>
          ))}
        </div>
      )}
      {pending.length > 0 && (
        <p className="px-1 text-xs text-soil-800/60">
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
  views,
  showManage = false,
}: {
  title: string;
  events: HostedEvent[];
  views: Map<string, number>;
  showManage?: boolean;
}) {
  if (events.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-extrabold">{title}</h2>
      {events.map((e) => {
        const going = e.attendees.filter((a) => a.status === "going");
        const waitlist = e.attendees.filter((a) => a.status === "waitlist");
        const viewers = views.get(e.id) ?? 0;
        const rate = rsvpRate(rsvpCount(e.attendees), viewers);
        const checkIn =
          going.length > 0 &&
          e.status !== "cancelled" &&
          isCheckInOpen(e.start_time, e.end_time);
        return (
          <Card key={e.id} id={`party-${e.id}`} className="scroll-mt-4 space-y-3 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Link
                  href={`/events/${e.id}`}
                  className="font-display font-extrabold hover:text-spud-500"
                >
                  {e.title}
                </Link>
                <p className="text-sm text-soil-800/60">
                  {formatEventDate(e.start_time, e.timezone)} ·{" "}
                  {formatEventTime(e.start_time, e.timezone)}
                </p>
              </div>
              <Badge tone={statusLabel(e) === "Live" ? "positive" : "neutral"}>
                {statusLabel(e)}
              </Badge>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">
                {going.length}/{e.capacity} going
                {waitlist.length > 0 && ` · ${waitlist.length} waitlisted`}
              </span>
              <span className="text-soil-800/50">
                {Math.round((going.length / e.capacity) * 100)}% full
              </span>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-soil-800/50">
              <Eye className="size-3.5" />
              {viewers} {viewers === 1 ? "view" : "views"}
              {rate !== null && ` · ${formatPercent(rate)} RSVP'd`}
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-soil-800/5">
              <div
                className="h-full rounded-full bg-sprout-400"
                style={{
                  width: `${Math.min(100, (going.length / e.capacity) * 100)}%`,
                }}
              />
            </div>

            {checkIn && <CheckInList guests={going} />}

            {going.length > 0 && !checkIn && (
              <div className="space-y-2">
                {going.slice(0, 6).map((a) => (
                  <div key={a.id} className="flex items-center gap-2 text-sm">
                    <Avatar
                      src={a.profile.avatar_url}
                      name={a.profile.display_name ?? a.profile.username}
                      size="sm"
                    />
                    <span className="font-semibold">
                      {a.profile.display_name ?? a.profile.username}
                    </span>
                    {a.guests > 0 && <Badge>+{a.guests}</Badge>}
                    {a.checked_in_at && (
                      <Badge tone="positive">
                        <Check className="size-4" /> Came
                      </Badge>
                    )}
                    {a.message && (
                      <span className="truncate text-soil-800/60">
                        “{a.message}”
                      </span>
                    )}
                  </div>
                ))}
                {going.length > 6 && (
                  <p className="text-xs text-soil-800/50">
                    +{going.length - 6} more
                  </p>
                )}
              </div>
            )}

            {showManage && e.status === "published" && (
              <RepeatControl
                eventId={e.id}
                startTime={e.start_time}
                timezone={e.timezone}
                current={e.series?.active ? e.series.frequency : null}
              />
            )}

            {showManage && e.status === "published" && (
              <div className="flex items-center justify-end gap-1 border-t border-soil-800/5 pt-3">
                <Link href={`/events/${e.id}/edit`}>
                  <Button variant="ghost" size="sm">
                    <Pencil className="size-4" /> Edit
                  </Button>
                </Link>
                <CancelEventButton eventId={e.id} />
              </div>
            )}
          </Card>
        );
      })}
      {title === "Past & completed" && events.length > 0 && (
        <p className="flex items-center gap-1 text-xs text-soil-800/50">
          <Star className="size-3.5" /> Attendees can review you after parties
          end — reviews power your host rating.
        </p>
      )}
    </section>
  );
}

function statusLabel(e: HostedEvent) {
  if (e.status === "cancelled") return "Cancelled";
  if (e.status === "draft") return "Draft";
  if (e.status === "completed" || new Date(e.end_time ?? e.start_time) < new Date())
    return "Done";
  if (new Date(e.start_time) <= new Date()) return "Happening now";
  return "Live";
}
