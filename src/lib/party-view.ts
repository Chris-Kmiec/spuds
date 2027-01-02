export const VISITOR_KEY = "spuds_visitor_id";

/** The one Supabase call this needs; the real client fits it. */
export type ViewClient = {
  rpc: (
    fn: "record_party_view",
    args: { p_event_id: string; p_visitor_id: string },
  ) => PromiseLike<unknown>;
};

/**
 * Counts one view of a party for the host's numbers. Returns true when the
 * request was sent.
 *
 * Automated browsers (link-preview crawlers don't run JS at all, and our
 * read-only e2e suite sets `navigator.webdriver`) are skipped so they never
 * inflate the numbers. Storage that is blocked skips too, rather than
 * over-counting.
 *
 * Supabase's query builder is lazy: nothing goes over the wire until it is
 * awaited or `.then()` is called on it. Dropping the builder with `void`
 * sends nothing, which is why no view was ever recorded before this. The
 * result is ignored on purpose: it is analytics, and a failure is nobody's
 * problem at the party.
 */
export function recordPartyView(eventId: string, client: ViewClient): boolean {
  if (navigator.webdriver) return false;
  let visitorId: string;
  try {
    visitorId = localStorage.getItem(VISITOR_KEY) ?? crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, visitorId);
  } catch {
    return false;
  }
  client
    .rpc("record_party_view", { p_event_id: eventId, p_visitor_id: visitorId })
    .then(
      () => undefined,
      () => undefined,
    );
  return true;
}
