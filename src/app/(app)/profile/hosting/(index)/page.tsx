import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getCurrentProfile } from "@/lib/data";
import { loadPresence, withPresence } from "@/lib/presence";
import { createClient } from "@/lib/supabase/server";
import { statusLabel } from "../status";
import { formatPercent, hostAnalytics } from "@/lib/host-analytics";
import { attendanceStats, isCheckInOpen } from "@/lib/attendance";
import { splitParties, visiblePast } from "@/lib/host-dashboard";
import type { Attendee, EventRow } from "@/lib/types";
import { cn, formatEventDate, formatEventTime } from "@/lib/utils";
import { ChevronRight } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "Host dashboard" };

/**
 * Only what the dashboard shows. The per-party page (`[id]`) loads the full
 * guest list with profiles; here a row needs the party's title, time and
 * status plus who said yes, and the numbers need every party's RSVPs.
 */
type DashboardEvent = Pick<
  EventRow,
  "id" | "title" | "start_time" | "end_time" | "timezone" | "status" | "capacity"
> & { attendees: { user_id: string; status: Attendee["status"] }[] };

type DashboardRow = DashboardEvent & {
  attendees: (DashboardEvent["attendees"][number] & { checked_in_at: string | null })[];
};

export default async function HostDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ past?: string }>;
}) {
  const supabase = await createClient();
  const [{ userId }, { past: pastParam }] = await Promise.all([
    getCurrentProfile(),
    searchParams,
  ]);
  const showAllPast = pastParam === "all";

  const [{ data: eventsData }, { data: stats }, { data: viewRows }] =
    await Promise.all([
      supabase
        .from("events")
        .select(
          "id, title, start_time, end_time, timezone, status, capacity, attendees:event_attendees(user_id, status)",
        )
        .eq("host_id", userId!)
        // Cancelled and declined RSVPs count for nothing here.
        .in("attendees.status", ["going", "waitlist", "requested"])
        .order("start_time", { ascending: false }),
      supabase
        .from("host_stats")
        .select("*")
        .eq("host_id", userId!)
        .maybeSingle(),
      supabase.rpc("host_party_views"),
    ]);

  const loaded = (eventsData ?? []) as unknown as DashboardEvent[];
  // Check-ins come from party_presence() (migration 00048).
  const presence = await loadPresence(
    supabase,
    loaded.map((e) => e.id),
  );
  const events: DashboardRow[] = loaded.map((e) => ({
    ...e,
    attendees: withPresence(e.id, e.attendees, presence),
  }));
  const now = new Date();
  const { upcoming, past } = splitParties(events, now);
  // All upcoming parties, the most recent past ones and any past party
  // the host can still act on; the rest are a tap away.
  const pastShown = visiblePast(past, { showAll: showAllPast, now });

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

  const hasParties = upcoming.length > 0 || past.length > 0;

  return (
    <div data-page={hasParties ? "wide" : undefined} className="space-y-6">
      <PageHeader title="Host dashboard" back={{ href: "/profile", label: "Back to profile" }} />

      {/* Wide windows: parties first, numbers beside them. */}
      <div
        className={cn(
          "space-y-6",
          hasParties &&
            "lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8 lg:space-y-0"
        )}
      >
        {/* stats: only the ones that have something to say yet */}
        <Stats
          className={cn(
            hasParties &&
              "lg:sticky lg:top-[calc(var(--top-nav-h)+1.5rem)] lg:col-start-2 lg:row-start-1"
          )}
          items={[
            {
              label: "Views",
              value: totals.viewers > 0 ? String(totals.viewers) : null,
              hint: "People who opened your parties",
            },
            {
              label: "RSVP rate",
              value: totals.rsvpRate !== null ? formatPercent(totals.rsvpRate) : null,
              hint: `${totals.rsvps} RSVPs across ${events.length} ${events.length === 1 ? "party" : "parties"}`,
            },
            {
              label: "Attendance",
              value: attendance.rate !== null ? formatPercent(attendance.rate) : null,
              hint: `${attendance.showedUp} of ${attendance.expected} guests showed up`,
            },
            {
              label: "Repeat guests",
              value: totals.repeatRate !== null ? formatPercent(totals.repeatRate) : null,
              hint: `${totals.repeatGuests} of ${totals.guests} came back`,
            },
            {
              label: "Rating",
              value: reviewCount > 0 ? avgRating.toFixed(1) : null,
              hint: `${reviewCount} ${reviewCount === 1 ? "review" : "reviews"}`,
            },
          ]}
        />

        {hasParties && (
          <div className="space-y-6 lg:col-start-1 lg:row-start-1">
            <Section title="Upcoming" events={upcoming} />
            <Section title="Past" events={pastShown} />
            {pastShown.length < past.length && (
              <Link
                href="/profile/hosting?past=all"
                className="block px-1 text-sm font-semibold text-spud-500"
              >
                Show all {past.length} past parties
              </Link>
            )}
          </div>
        )}
      </div>

      {events.length === 0 && (
        <EmptyState
          title="You haven't hosted yet"
          action={
            <Link href="/create">
              <Button>Host a party</Button>
            </Link>
          }
        />
      )}
    </div>
  );
}

type Stat = {
  label: string;
  value: string | null;
  hint: string;
};

/** A compact row of the numbers that exist, so a new host doesn't stare at
 *  a grid of zeros. */
function Stats({ items, className }: { items: Stat[]; className?: string }) {
  const ready = items.filter((i) => i.value !== null);
  return (
    <section className={cn("space-y-2", className)}>
      {ready.length > 0 && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-card bg-surface p-5 sm:grid-cols-3 lg:grid-cols-2">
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
      {ready.length === 0 && (
        <p className="px-1 text-xs text-soil-800/70">
          Your numbers show up here as guests RSVP.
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
  events: DashboardRow[];
}) {
  if (events.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 font-display text-lg font-extrabold">{title}</h2>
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
                  <Badge tone="positive" className="shrink-0">
                    Who&apos;s here
                  </Badge>
                ) : requests > 0 && label === "Live" ? (
                  <Badge className="shrink-0 bg-soil-800 text-surface">
                    {requests} {requests === 1 ? "request" : "requests"}
                  </Badge>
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
