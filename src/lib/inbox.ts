/**
 * Ordering and bounding the messages inbox, kept pure so it's unit-tested.
 * Each conversation arrives with at most its latest message (the query
 * limits the embed to one, newest first).
 */

/** Conversations listed before the "Show all" link. */
export const INBOX_SHOWN = 100;

export type InboxConversation = {
  id: string;
  event: { start_time: string } | null;
  messages: { created_at: string }[];
};

/** The newest message of a conversation, whatever order the rows came in. */
export function latestMessage<M extends { created_at: string }>(messages: M[]): M | null {
  let best: M | null = null;
  for (const m of messages) if (!best || m.created_at > best.created_at) best = m;
  return best;
}

/**
 * Most recent activity first. Conversations nobody has written in go last,
 * newest party first, so an inbox of quiet party chats still reads in order.
 */
export function sortInbox<T extends InboxConversation>(conversations: T[]): T[] {
  return [...conversations].sort((a, b) => {
    const la = latestMessage(a.messages)?.created_at ?? "";
    const lb = latestMessage(b.messages)?.created_at ?? "";
    if (la !== lb) return lb.localeCompare(la);
    const sa = a.event?.start_time ?? "";
    const sb = b.event?.start_time ?? "";
    if (sa !== sb) return sb.localeCompare(sa);
    return a.id.localeCompare(b.id);
  });
}

/** The conversations to render: the first `limit`, or all of them when asked. */
export function visibleInbox<T>(sorted: T[], opts: { showAll?: boolean; limit?: number } = {}): T[] {
  const { showAll = false, limit = INBOX_SHOWN } = opts;
  return showAll ? sorted : sorted.slice(0, limit);
}

/** Splits ids into groups small enough for one `in.(...)` URL. */
export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
