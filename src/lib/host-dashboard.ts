/**
 * Which of a host's parties the dashboard lists, kept pure so it's
 * unit-tested. The dashboard used to render every party the host ever
 * ran; a long-time host got a page of hundreds of rows. Now it shows all
 * upcoming parties, the most recent past ones, and every past party the
 * host can still act on, with a link to the rest.
 */
import { isCheckInOpen } from "./attendance";

/** Past parties listed before the "Show all" link. */
export const PAST_PARTIES_SHOWN = 20;

export type DashboardParty = {
  status: string;
  start_time: string;
  end_time: string | null;
};

/** Upcoming: published and not started. Past: finished, or already started. Drafts are neither. */
export function splitParties<T extends DashboardParty>(parties: T[], now = new Date()) {
  const upcoming = parties.filter(
    (e) => e.status === "published" && new Date(e.start_time) > now,
  );
  const past = parties.filter(
    (e) => e.status === "completed" || new Date(e.start_time) <= now,
  );
  return { upcoming, past };
}

/**
 * A party the host can still do something with: check-in is open (an hour
 * before start until a week after the end) and it wasn't cancelled.
 */
export function hostCanStillAct(e: DashboardParty, now = new Date()) {
  return e.status !== "cancelled" && isCheckInOpen(e.start_time, e.end_time, now);
}

/**
 * The past parties to render, in the order given (newest first). The first
 * `limit` always show; so does any party the host can still act on,
 * wherever it sits, so an open check-in is never hidden behind "Show all".
 */
export function visiblePast<T extends DashboardParty>(
  past: T[],
  opts: { showAll?: boolean; limit?: number; now?: Date } = {},
): T[] {
  const { showAll = false, limit = PAST_PARTIES_SHOWN, now = new Date() } = opts;
  if (showAll) return past;
  return past.filter((e, i) => i < limit || hostCanStillAct(e, now));
}
