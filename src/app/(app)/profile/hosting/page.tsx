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
import { cn, formatEventDate, formatEventTime } from "@/lib/utils";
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

      {/* stats */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          label="Views"
          value={String(totals.viewers)}
          hint="Unique people who opened your parties"
        />
        <StatCard
          label="RSVP rate"
          value={formatPercent(totals.rsvpRate)}
          hint={`${totals.rsvps} RSVPs across ${events.length} ${events.length === 1 ? "party" : "parties"}`}
        />
        <StatCard
          label="Attendance"
          value={formatPercent(attendance.rate)}
          hint={
            attendance.rate !== null
              ? `${attendance.showedUp} of ${attendance.expected} guests showed up`
              : "Check guests in at your parties to track this"
          }
        />
        <StatCard
          label="Repeat guests"
          value={formatPercent(totals.repeatRate)}
          hint={
            totals.guests > 0
              ? `${totals.repeatGuests} of ${totals.guests} came back for another party`
              : "Guests who come to 2+ of your parties"
          }
        />
        <StatCard
          label="Rating"
          className="col-span-2"
          value={
            reviewCount > 0
              ? `${avgRating.toFixed(1)} ★ (${reviewCount})`
              : "No reviews yet"
          }
        />
      </div>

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

function StatCard({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  className?: string;
}) {
  return (
    <Card className={cn("p-4", className)}>
      <p className="text-xs font-semibold uppercase tracking-wide text-soil-800/50">
        {label}
      </p>
      <p className="mt-1 font-display text-xl font-black">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-soil-800/50">{hint}</p>}
    </Card>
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
              <Badge tone={e.status === "published" ? "positive" : "neutral"}>
                {e.status}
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
