import { DiscoverExplorer } from "./discover-explorer";
import { DiscoverSearchCompact } from "@/components/discover-search";
import { type EventCardData } from "@/components/event-card";
import { NotificationBell } from "@/components/notification-bell";
import { getBlockedIds, getCurrentProfile } from "@/lib/data";
import { hidesDemoParties, labelsDemoParties } from "@/lib/demo";
import { getDemoMode } from "@/lib/demo-mode";
import { DEFAULT_PARTY_HOURS } from "@/lib/map-pins";
import { createClient } from "@/lib/supabase/server";
import type { EventRow, GamingProfile, Profile, ClanSummary, PartySeries } from "@/lib/types";
import { searchTerm } from "@/lib/utils";
import { Suspense } from "react";

export const metadata = { title: "Discover" };

/** The event columns a Discover card, pin and sheet read. */
const CARD_COLUMNS =
  "id, host_id, community_id, title, image_url, event_type, games, platforms, start_time, end_time, timezone, location_name, area, latitude, longitude, capacity, join_mode, visibility, demo, price, skill_level, featured, status, created_at, series_id";

type RawEvent = Omit<EventRow, "description" | "rules" | "equipment"> & {
  host: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  attendees: { status: string }[];
  clan: ClanSummary | null;
  series: PartySeries | null;
};

function toCard(
  e: RawEvent,
  ratings: Map<string, number>,
  labelDemos: boolean
): EventCardData {
  return {
    ...e,
    example: labelDemos && e.demo,
    going: e.attendees.filter((a) => a.status === "going").length,
    hostRating: ratings.get(e.host_id) ?? null,
  };
}

function isWeekend(iso: string) {
  const day = new Date(iso).getDay(); // 0 = Sunday, 6 = Saturday
  return day === 0 || day === 6;
}

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    type?: string;
    when?: string;
    view?: string;
  }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { profile } = await getCurrentProfile();
  const demoMode = await getDemoMode();

  let query = supabase
    .from("events")
    // Only what a card and a pin need. Description, rules and equipment
    // belong to the party page; sent here they travelled to every phone
    // inside the page for sixty parties at a time.
    .select(
      `${CARD_COLUMNS}, host:profiles!events_host_id_fkey(id, username, display_name, avatar_url), attendees:event_attendees(status), clan:communities(name, slug, image_url), series:party_series(frequency, active)`
    )
    .eq("status", "published")
    // Invite-only parties never appear here, even for people invited to them.
    .eq("visibility", "public")
    // Parties stay on Discover until they end, so live ones show on the
    // map. No end time: assume they run DEFAULT_PARTY_HOURS.
    .or(
      `end_time.gt.${new Date().toISOString()},and(end_time.is.null,start_time.gt.${new Date(Date.now() - DEFAULT_PARTY_HOURS * 3600_000).toISOString()})`
    )
    .order("start_time", { ascending: true })
    .limit(60);

  // The search text goes into a filter expression, where commas, brackets
  // and wildcards have meaning: a search for "Catan, anyone?" used to break
  // the query. Keep words, drop the punctuation.
  const q = searchTerm(params.q);
  if (q) {
    query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
  }
  if (params.type) query = query.eq("event_type", params.type);
  // The founder's switch: demo parties can be kept off Discover and the map.
  if (hidesDemoParties(demoMode, profile?.id)) query = query.eq("demo", false);

  const [
    { data: eventsData },
    { data: gamingProfile },
    { count: unreadCount },
    // Hide parties hosted by people the viewer blocked or was blocked by.
    blocked,
  ] = await Promise.all([
    query,
    profile
      ? supabase
          .from("gaming_profiles")
          .select("*")
          .eq("user_id", profile.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    profile
      ? supabase
          .from("notifications")
          .select("*", { count: "exact", head: true })
          .eq("user_id", profile.id)
          .eq("read", false)
      : Promise.resolve({ count: 0 }),
    getBlockedIds(),
  ]);

  const events = ((eventsData ?? []) as unknown as RawEvent[]).filter(
    (e) => !blocked.has(e.host_id)
  );

  // Host ratings in one query
  const hostIds = [...new Set(events.map((e) => e.host_id))];
  const ratings = new Map<string, number>();
  if (hostIds.length > 0) {
    const { data: stats } = await supabase
      .from("host_stats")
      .select("host_id, avg_rating, review_count")
      .in("host_id", hostIds);
    for (const s of stats ?? []) {
      if (Number(s.review_count) > 0)
        ratings.set(s.host_id as string, Number(s.avg_rating));
    }
  }

  let cards = events.map((e) => toCard(e, ratings, labelsDemoParties(demoMode)));
  const gp = gamingProfile as GamingProfile | null;

  // Day-of-week filter (Sat/Sun = weekend), matching how dates are displayed.
  if (params.when === "weekend") {
    cards = cards.filter((c) => isWeekend(c.start_time));
  } else if (params.when === "weekday") {
    cards = cards.filter((c) => !isWeekend(c.start_time));
  }

  const filtering = !!params.q || !!params.type || !!params.when;

  // "For you": featured parties, then ones with games the viewer plays.
  const favoriteGames = new Set(gp?.favorite_games ?? []);
  const forYouIds = [
    ...cards.filter((e) => e.featured),
    ...cards.filter(
      (e) => !e.featured && e.games.some((g) => favoriteGames.has(g))
    ),
  ].map((e) => e.id);

  const viewer = profile
    ? { latitude: profile.latitude, longitude: profile.longitude }
    : null;
  const mapCenter = {
    lat: profile?.latitude ?? 42.3314, // Detroit fallback (launch city)
    lng: profile?.longitude ?? -83.0458,
  };
  const firstName = profile?.display_name?.split(" ")[0] ?? profile?.username;

  return (
    <DiscoverExplorer
      parties={cards}
      forYouIds={forYouIds}
      favoriteGames={gp?.favorite_games ?? []}
      viewer={viewer}
      center={mapCenter}
      areaLabel={profile?.location ?? null}
      token={process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? null}
      filtering={filtering}
      greeting={
        firstName
          ? `Hey ${firstName}! What are we playing this week?`
          : null
      }
      // Old map links (?view=map) open with the map showing.
      initialSnap={params.view === "map" ? "peek" : "half"}
      topBar={
        <Suspense>
          <DiscoverSearchCompact
            trailing={
              profile && (
                <NotificationBell
                  userId={profile.id}
                  initialUnread={unreadCount ?? 0}
                />
              )
            }
          />
        </Suspense>
      }
      footnote={
        gp && gp.favorite_games.length > 0 && !filtering ? (
          <p className="text-center text-xs text-soil-800/70">
            Picks based on {gp.favorite_games.slice(0, 3).join(", ")}
            {gp.favorite_games.length > 3 ? "…" : ""}
          </p>
        ) : null
      }
    />
  );
}
