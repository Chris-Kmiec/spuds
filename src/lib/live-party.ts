import { isLiveNow } from "@/lib/live";
import { createClient } from "@/lib/supabase/server";
import { loadPresence } from "@/lib/presence";
import { cache } from "react";

export type LiveParty = {
  id: string;
  title: string;
  role: "host" | "guest";
  /** guests only: have they tapped "I'm here"? */
  checkedIn: boolean;
};

/**
 * The party this member is at, or about to be: one they host or are going
 * to, inside its live window (30 minutes before the start until it ends).
 * Null most of the time. Read once per request, for the banner that offers
 * "I'm here" wherever in the app they happen to be.
 */
export const getLiveParty = cache(async (userId: string | null): Promise<LiveParty | null> => {
  if (!userId) return null;
  const supabase = await createClient();
  const now = Date.now();
  // Anything that could be live: started in the last day, or starts within 30 minutes.
  const from = new Date(now - 24 * 3_600_000).toISOString();
  const to = new Date(now + 30 * 60_000).toISOString();

  const [{ data: going }, { data: hosting }] = await Promise.all([
    supabase
      .from("event_attendees")
      .select("event:events!inner(id, title, start_time, end_time, status)")
      .eq("user_id", userId)
      .eq("status", "going")
      .eq("event.status", "published")
      .gte("event.start_time", from)
      .lte("event.start_time", to),
    supabase
      .from("events")
      .select("id, title, start_time, end_time")
      .eq("host_id", userId)
      .eq("status", "published")
      .gte("start_time", from)
      .lte("start_time", to),
  ]);

  type Party = { id: string; title: string; start_time: string; end_time: string | null };
  const live: (LiveParty & { start: string })[] = [];
  // Check-ins are private (migration 00048): read your own through party_presence().
  const liveGoing = (going ?? [])
    .map((row) => row.event as unknown as Party)
    .filter((e) => isLiveNow(e.start_time, e.end_time));
  const presence = await loadPresence(supabase, liveGoing.map((e) => e.id));
  const mine = new Set(presence.filter((p) => p.user_id === userId).map((p) => p.event_id));
  for (const e of liveGoing) {
    live.push({ id: e.id, title: e.title, role: "guest", checkedIn: mine.has(e.id), start: e.start_time });
  }
  for (const e of (hosting ?? []) as Party[]) {
    if (isLiveNow(e.start_time, e.end_time))
      live.push({ id: e.id, title: e.title, role: "host", checkedIn: false, start: e.start_time });
  }
  if (live.length === 0) return null;
  // Two at once is rare: prefer one still waiting for "I'm here", then the earliest.
  live.sort(
    (a, b) =>
      Number(a.role === "guest" && !a.checkedIn ? 0 : 1) - Number(b.role === "guest" && !b.checkedIn ? 0 : 1) ||
      a.start.localeCompare(b.start),
  );
  const { start: _start, ...party } = live[0];
  void _start;
  return party;
});
