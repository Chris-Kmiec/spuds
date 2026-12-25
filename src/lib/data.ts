import { createClient } from "@/lib/supabase/server";
import { loadShowedUpCounts } from "@/lib/presence";
import { countFinished } from "@/lib/profile-line";
import type { MyProfile, PartyLocation, Profile } from "@/lib/types";
import { cache } from "react";

import type { ProfileViewData } from "@/components/profile-view";

/**
 * Current auth user + their profile, or nulls when signed out. Cached per
 * request, since a layout and its page usually both need it.
 */
export const getCurrentProfile = cache(async function getCurrentProfile(): Promise<{
  userId: string | null;
  profile: MyProfile | null;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { userId: null, profile: null };

  const [{ data: profile }, { data: mine }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase
      .from("profile_private")
      .select("latitude, longitude")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  return {
    userId: user.id,
    profile: profile
      ? {
          ...profile,
          latitude: mine?.latitude ?? null,
          longitude: mine?.longitude ?? null,
        }
      : null,
  };
});

/** Everything a profile page needs, by username. */
export async function getProfileViewData(
  username: string
): Promise<ProfileViewData | null> {
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("username", username)
    .maybeSingle();

  if (!profile) return null;

  // Parties that have happened only: a plan isn't a party you've been to,
  // and a party published for next month isn't one you've hosted yet.
  // Each person has a handful of these, so the rows are counted here with
  // the same end rule as the map and the database (end, or start + 4 h).
  const [
    { data: gamingProfile },
    { data: goingRows },
    { count: showedUp },
    { data: hostedRows },
    { data: reviews },
    { data: stats },
  ] = await Promise.all([
    supabase
      .from("gaming_profiles")
      .select("*")
      .eq("user_id", profile.id)
      .maybeSingle(),
    supabase
      .from("event_attendees")
      .select("event:events!inner(start_time, end_time)")
      .eq("user_id", profile.id)
      .eq("status", "going")
      .in("event.status", ["published", "completed"]),
    // Parties they were checked in at, once over (check-ins themselves are
    // private, migration 00048). Errors read as 0.
    loadShowedUpCounts(supabase, [profile.id]).then((m) => ({
      count: m.get(profile.id) ?? 0,
    })),
    supabase
      .from("events")
      .select("start_time, end_time")
      .eq("host_id", profile.id)
      .in("status", ["published", "completed"]),
    supabase
      .from("reviews")
      .select("*, reviewer:profiles!reviews_reviewer_id_fkey(*)")
      .eq("reviewed_user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("host_stats")
      .select("avg_rating")
      .eq("host_id", profile.id)
      .maybeSingle(),
  ]);

  type Timed = { start_time: string; end_time: string | null };
  const now = Date.now();
  const eventsAttended = countFinished(
    ((goingRows ?? []) as unknown as { event: Timed | null }[])
      .map((r) => r.event)
      .filter((e): e is Timed => !!e),
    now
  );
  const eventsHosted = countFinished((hostedRows ?? []) as Timed[], now);

  return {
    profile: profile as Profile,
    gamingProfile: gamingProfile as ProfileViewData["gamingProfile"],
    eventsAttended,
    showedUp: showedUp ?? 0,
    eventsHosted,
    avgRating: Number(stats?.avg_rating ?? 0),
    reviews: (reviews ?? []) as ProfileViewData["reviews"],
  };
}

/**
 * The exact address and pin of a party, or null when the viewer isn't the
 * host or a confirmed guest (RLS hides the row; logged-out viewers get a
 * permission error, which also means "hidden").
 */
export const getPartyLocation = cache(async function getPartyLocation(
  eventId: string
): Promise<PartyLocation | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_locations")
    .select("event_id, address, latitude, longitude")
    .eq("event_id", eventId)
    .maybeSingle();
  if (error) return null;
  return (data as PartyLocation | null) ?? null;
});

/**
 * Everyone the signed-in user has blocked or been blocked by. The app
 * hides these people's parties, DMs and chat messages; the database stops
 * RSVPs, DMs and follows between them (migration 00024).
 */
export const getBlockedIds = cache(async function getBlockedIds(): Promise<
  Set<string>
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Set();
  const { data } = await supabase.rpc("blocked_user_ids");
  return new Set(((data ?? []) as unknown as string[]).map(String));
});
