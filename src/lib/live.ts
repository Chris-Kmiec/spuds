/**
 * Live mode: what the party page shows the host and going guests while the
 * party is on (see docs/design/live-mode.md). Pure, so it can be unit tested.
 */
import { yourGame } from "./map-pins";

const MINUTE = 60_000;
/** Live mode, and guest check-in, open this long before the start. */
export const LIVE_OPENS_BEFORE_MS = 30 * MINUTE;
/** A party with no end time is treated as running this long. */
export const LIVE_DEFAULT_HOURS = 4;

/** Matches check_in_myself() in migration 00046: 30 minutes before the start until the end. */
export function isLiveNow(startTime: string, endTime: string | null, now: Date = new Date()) {
  const start = new Date(startTime).getTime();
  const end = endTime ? new Date(endTime).getTime() : start + LIVE_DEFAULT_HOURS * 60 * MINUTE;
  const t = now.getTime();
  return t >= start - LIVE_OPENS_BEFORE_MS && t <= end;
}

export type LivePerson = {
  userId: string;
  /** the RSVP row, for the host's check-in buttons; null for the host */
  attendeeId: string | null;
  username: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  /** friends they said they'd bring, who have no account of their own */
  guests: number;
  isHost: boolean;
  isYou: boolean;
  /** "You both play Catan", "Plays Catan, Mario Kart", or null */
  caption: string | null;
};

type Person = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
};
type GoingGuest = {
  id: string;
  user_id: string;
  guests: number;
  checked_in_at?: string | null;
  profile: Person;
};

/** One line that gives two strangers something to talk about. */
export function gameCaption(
  theirGames: string[] | null | undefined,
  viewerGames: string[] | null | undefined,
  isYou: boolean,
): string | null {
  const games = (theirGames ?? []).map((g) => g.trim()).filter(Boolean);
  if (games.length === 0) return null;
  if (!isYou) {
    const mine = viewerGames ?? [];
    const shared = games.filter((g) => yourGame([g], mine) !== null);
    if (shared.length > 0) {
      const more = shared.length - 1;
      return `You both play ${shared[0]}${more > 0 ? ` +${more}` : ""}`;
    }
  }
  return `Plays ${games.slice(0, 2).join(", ")}`;
}

/**
 * Who's here and who's on their way. The host heads the "here" list (it's
 * their party), then you, then guests in the order they arrived. People
 * the viewer has blocked, or who blocked them, are left out of both.
 */
export function liveRoster(input: {
  host: Person;
  going: GoingGuest[];
  viewerId: string | null;
  /** favourite games by user id, for everyone listed and the viewer */
  games: Map<string, string[]>;
  blocked: Set<string>;
}): { here: LivePerson[]; onTheirWay: LivePerson[] } {
  const { host, going, viewerId, games, blocked } = input;
  const viewerGames = viewerId ? games.get(viewerId) : undefined;
  const person = (p: Person, extra: Pick<LivePerson, "attendeeId" | "guests" | "isHost">): LivePerson => ({
    userId: p.id,
    username: p.username,
    name: p.display_name ?? p.username,
    avatarUrl: p.avatar_url,
    bio: p.bio?.trim() || null,
    isYou: p.id === viewerId,
    caption: gameCaption(games.get(p.id), viewerGames, p.id === viewerId),
    ...extra,
  });

  const visible = going.filter((a) => a.user_id === viewerId || !blocked.has(a.user_id));
  const arrived = visible
    .filter((a) => a.checked_in_at)
    .sort((a, b) => {
      if (a.user_id === viewerId) return -1;
      if (b.user_id === viewerId) return 1;
      return String(a.checked_in_at).localeCompare(String(b.checked_in_at));
    });
  const coming = visible.filter((a) => !a.checked_in_at);
  const row = (a: GoingGuest) => person(a.profile, { attendeeId: a.id, guests: a.guests ?? 0, isHost: false });

  return {
    here: [
      ...(host.id === viewerId || !blocked.has(host.id)
        ? [person(host, { attendeeId: null, guests: 0, isHost: true })]
        : []),
      ...arrived.map(row),
    ],
    onTheirWay: coming.map(row),
  };
}

/** How many people a row stands for: the member plus the friends they brought. */
export function headcount(people: LivePerson[]) {
  return people.reduce((n, p) => n + 1 + p.guests, 0);
}
