import { Logo, Mascot } from "@/components/brand";
import { EventCard, type EventCardData } from "@/components/event-card";
import { LegalLinks } from "@/components/legal-page";
import { Button } from "@/components/ui/button";
import { LAUNCH_AREA } from "@/lib/constants";
import { getCurrentProfile } from "@/lib/data";
import { hidesDemoParties, labelsDemoParties } from "@/lib/demo";
import { getDemoMode } from "@/lib/demo-mode";
import { DEFAULT_PARTY_HOURS, earliestLiveStart } from "@/lib/map-pins";
import { createClient } from "@/lib/supabase/server";
import type { ClanSummary, EventRow, PartySeries, Profile } from "@/lib/types";
import { distanceMiles } from "@/lib/utils";
import Link from "next/link";

export const metadata = {
  title: `Game nights near ${LAUNCH_AREA.name}`,
  description: `Upcoming game nights near ${LAUNCH_AREA.name}: video games, board games, watch parties and more. See what's on, then join to save your spot.`,
};

type Row = EventRow & {
  host: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  attendees: { status: string }[];
  clan: ClanSummary | null;
  series: PartySeries | null;
};

/**
 * What's on, for anyone: the page to link from a Reddit post or a venue's
 * flyer, so people can see Spuds is real before being asked to sign up.
 *
 * It shows only what a signed-out visitor may already see on a party page:
 * the area and the venue's name, never a street address (the database keeps
 * those for the host and going guests). Invite-only parties never appear.
 */
export default async function PublicPartiesPage() {
  const supabase = await createClient();
  const { userId } = await getCurrentProfile();
  const demoMode = await getDemoMode();
  const now = Date.now();

  // One degree of latitude is about 69 miles; longitude shrinks with latitude.
  const latSpan = LAUNCH_AREA.miles / 69;
  const lngSpan = LAUNCH_AREA.miles / (69 * Math.cos((LAUNCH_AREA.latitude * Math.PI) / 180));

  let query = supabase
    .from("events")
    .select(
      "*, host:profiles!events_host_id_fkey(id, username, display_name, avatar_url), attendees:event_attendees(status), clan:communities(name, slug, image_url), series:party_series(frequency, active)",
    )
    .eq("status", "published")
    .eq("visibility", "public")
    .or(
      `end_time.gt.${new Date(now).toISOString()},and(end_time.is.null,start_time.gt.${new Date(now - DEFAULT_PARTY_HOURS * 3_600_000).toISOString()})`,
    )
    // Nothing that started over a day ago can still be on (see Discover).
    .gte("start_time", earliestLiveStart(now))
    // A box around the launch area first, so a busy city elsewhere can't
    // crowd these out of the query; the exact distance is checked below.
    .gte("latitude", LAUNCH_AREA.latitude - latSpan)
    .lte("latitude", LAUNCH_AREA.latitude + latSpan)
    .gte("longitude", LAUNCH_AREA.longitude - lngSpan)
    .lte("longitude", LAUNCH_AREA.longitude + lngSpan)
    .order("start_time", { ascending: true })
    .limit(200);
  if (hidesDemoParties(demoMode, userId)) query = query.eq("demo", false);
  const { data } = await query;

  const parties: EventCardData[] = ((data ?? []) as unknown as Row[])
    .filter(
      (e) =>
        e.latitude != null &&
        e.longitude != null &&
        distanceMiles(LAUNCH_AREA.latitude, LAUNCH_AREA.longitude, e.latitude, e.longitude) <=
          LAUNCH_AREA.miles,
    )
    .slice(0, 60)
    .map((e) => ({
      ...e,
      going: e.attendees.filter((a) => a.status === "going").length,
      example: labelsDemoParties(demoMode) && e.demo,
    }));

  return (
    <div className="space-y-6 pb-10">
      {!userId && (
        <header className="flex items-center justify-between">
          <Link href="/" aria-label="Spuds home">
            <Logo />
          </Link>
          <Link href="/login?next=/discover" className="text-sm font-semibold text-spud-500">
            Log in
          </Link>
        </header>
      )}

      <div>
        <h1 className="font-display text-3xl font-extrabold">
          Game nights near {LAUNCH_AREA.name}
        </h1>
        <p className="mt-1 text-soil-800/70">
          {parties.length === 0
            ? "Nothing is posted right now."
            : parties.length === 1
              ? "1 party coming up. Tap it to see the details."
              : `${parties.length} parties coming up. Tap one to see the details.`}{" "}
          The exact address is shared once you&apos;re going.
        </p>
      </div>

      {parties.length === 0 ? (
        <div className="flex flex-col items-center rounded-card bg-surface px-4 py-10 text-center">
          <Mascot className="size-20" />
          <p className="mt-4 font-display text-xl font-extrabold">Be the first to host one</p>
          <p className="mt-1 max-w-sm text-sm text-soil-800/70">
            A couch, a console or a box of board games is all it takes. Post a
            party and we&apos;ll help you fill it.
          </p>
          <Link href={userId ? "/create" : "/signup?next=/create"} className="mt-5">
            <Button size="lg">Host a party</Button>
          </Link>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {parties.map((party) => (
            <li key={party.id}>
              <EventCard event={party} viewer={null} />
            </li>
          ))}
        </ul>
      )}

      {!userId && (
        <div className="rounded-card bg-surface p-5 text-center">
          <p className="font-display text-xl font-extrabold">Want in?</p>
          <p className="mt-1 text-sm text-soil-800/70">
            Join free to save your spot, chat with the group and get the address.
          </p>
          <Link href="/signup?next=/discover" className="mt-4 inline-block">
            <Button size="lg">Join Spuds</Button>
          </Link>
          <LegalLinks className="mt-5" />
        </div>
      )}
    </div>
  );
}
