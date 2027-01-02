import { createClient } from "@/lib/supabase/server";
import { loadShowedUpCounts } from "@/lib/presence";
import type { MyProfile, PartyLocation, Profile } from "@/lib/types";
import { cache } from "react";

import type { ProfileViewData } from "@/components/profile-view";

/**
 * The signed-in user's id, or null. One round trip, cached per request:
 * most queries need only the id, so a page can start them alongside
 * `getCurrentProfile()` instead of waiting for the profile row first.
 */
export const getUserId = cache(async function getUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
});

/**
 * Current auth user + their profile, or nulls when signed out. Cached per
 * request, since a layout and its page usually both need it. Two round
 * trips (the user, then the profile); start anything that needs only the
 * id next to it, not after it.
 */
export const getCurrentProfile = cache(async function getCurrentProfile(): Promise<{
  userId: string | null;
  profile: MyProfile | null;
}> {
  const userId = await getUserId();
  if (!userId) return { userId: null, profile: null };

  const supabase = await createClient();
  const [{ data: profile }, { data: mine }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase
      .from("profile_private")
      .select("latitude, longitude")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  return {
    userId,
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
  return getProfileViewDataFor(profile as Profile);
}

/**
 * Everything a profile page needs, for a profile row already in hand (the
 * signed-in user's own page skips the lookup by username).
 */
export async function getProfileViewDataFor(
  profile: Profile
): Promise<ProfileViewData> {
  const supabase = await createClient();

  const [
    { data: gamingProfile },
    { count: eventsAttended },
    { count: showedUp },
    { count: eventsHosted },
    { count: followers },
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
      .select("id", { count: "exact", head: true })
      .eq("user_id", profile.id)
      .eq("status", "going"),
    // Parties they were checked in at, once over (check-ins themselves are
    // private, migration 00048). Errors read as 0.
    loadShowedUpCounts(supabase, [profile.id]).then((m) => ({
      count: m.get(profile.id) ?? 0,
    })),
    supabase
      .from("events")
      .select("*", { count: "exact", head: true })
      .eq("host_id", profile.id)
      .in("status", ["published", "completed"]),
    supabase
      .from("follows")
      .select("*", { count: "exact", head: true })
      .eq("following_id", profile.id),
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

  return {
    profile,
    gamingProfile: gamingProfile as ProfileViewData["gamingProfile"],
    eventsAttended: eventsAttended ?? 0,
    showedUp: showedUp ?? 0,
    eventsHosted: eventsHosted ?? 0,
    followers: followers ?? 0,
    avgRating: Number(stats?.avg_rating ?? 0),
    reviews: (reviews ?? []) as ProfileViewData["reviews"],
  };
}

/**
 * The exact address and pin of a party, or null when the viewer isn't the
 * host or a confirmed guest. A failed read is null too, so never save what
 * this returns: the edit form asks for the address itself.
 */
export const getPartyLocation = cache(async function getPartyLocation(
  eventId: string
): Promise<PartyLocation | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("event_locations")
    .select("event_id, address, latitude, longitude")
    .eq("event_id", eventId)
    .maybeSingle();
  return data as PartyLocation | null;
});

/**
 * Everyone the signed-in user has blocked or been blocked by. The app
 * hides these people's parties, DMs and chat messages; the database stops
 * RSVPs, DMs and follows between them (migration 00024).
 */
export const getBlockedIds = cache(async function getBlockedIds(): Promise<
  Set<string>
> {
  const userId = await getUserId();
  if (!userId) return new Set();
  const supabase = await createClient();
  const { data } = await supabase.rpc("blocked_user_ids");
  return new Set(((data ?? []) as unknown as string[]).map(String));
});

/** Unread notifications for the bell. One round trip; needs only the id. */
export const getUnreadCount = cache(async function getUnreadCount(
  userId: string
): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("read", false);
  return count ?? 0;
});
