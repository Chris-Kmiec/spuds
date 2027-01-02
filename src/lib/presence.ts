/**
 * Check-ins are private (migration 00048). `checked_in_at` and
 * `checked_in_by` can't be read from event_attendees through the API any
 * more, so a `select("*")` there fails. List ATTENDEE_COLUMNS instead, and
 * get check-ins from party_presence(), which answers only the host and the
 * party's going guests.
 */

/** Every event_attendees column the API lets people read. */
export const ATTENDEE_COLUMNS = "id, event_id, user_id, status, guests, message, joined_at";

export type PresenceRow = {
  event_id: string;
  user_id: string;
  checked_in_at: string;
  checked_in_by: "self" | "host" | null;
};

type RpcClient = {
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: unknown }>;
};

/**
 * Who has checked in at these parties, as far as the viewer may know.
 * Empty for anyone who isn't the host or a going guest, and on any error
 * (the page then simply shows nobody as arrived).
 */
export async function loadPresence(
  supabase: RpcClient,
  eventIds: string[],
): Promise<PresenceRow[]> {
  if (eventIds.length === 0) return [];
  const { data, error } = await supabase.rpc("party_presence", { p_events: eventIds });
  if (error || !Array.isArray(data)) return [];
  return data as PresenceRow[];
}

/**
 * One string that changes whenever a party's check-ins change: who has
 * arrived and when. The live page compares it between polls so it only
 * reloads when there is something new to show.
 */
export function presenceSignature(eventId: string, presence: PresenceRow[]): string {
  return presence
    .filter((p) => p.event_id === eventId)
    .map((p) => `${p.user_id}:${p.checked_in_at}`)
    .sort()
    .join("|");
}

/** Puts each guest's check-in back on their attendee row for one party. */
export function withPresence<T extends { user_id: string }>(
  eventId: string,
  rows: T[],
  presence: PresenceRow[],
): (T & { checked_in_at: string | null; checked_in_by: "self" | "host" | null })[] {
  const byUser = new Map(
    presence.filter((p) => p.event_id === eventId).map((p) => [p.user_id, p] as const),
  );
  return rows.map((r) => {
    const p = byUser.get(r.user_id);
    return { ...r, checked_in_at: p?.checked_in_at ?? null, checked_in_by: p?.checked_in_by ?? null };
  });
}

/** "Showed up to N parties", for each of these people (finished parties in the last 12 months). */
export async function loadShowedUpCounts(
  supabase: RpcClient,
  userIds: string[],
): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const { data, error } = await supabase.rpc("showed_up_counts", { p_users: userIds });
  if (error || !Array.isArray(data)) return new Map();
  return new Map(
    (data as { user_id: string; parties: number }[]).map((r) => [r.user_id, Number(r.parties)]),
  );
}
