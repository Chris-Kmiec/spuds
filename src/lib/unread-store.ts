/**
 * One live unread count per signed-in person, shared by every bell on the
 * page. A page can show two bells (the top bar and Discover's search band,
 * one hidden by CSS); before this each opened its own realtime channel.
 * Now the first bell to mount opens the channel, later ones share it, and
 * the last to leave closes it.
 *
 * `open` is injected so the counting logic can be tested without a socket:
 * it starts listening for the person's new notifications and returns a
 * function that stops.
 */
export type Opener = (userId: string, onNew: () => void) => () => void;

type Entry = {
  count: number;
  refs: number;
  close: (() => void) | null;
  listeners: Set<() => void>;
};

export function createUnreadStore(open: Opener) {
  const entries = new Map<string, Entry>();

  function entry(userId: string): Entry {
    let e = entries.get(userId);
    if (!e) {
      e = { count: 0, refs: 0, close: null, listeners: new Set() };
      entries.set(userId, e);
    }
    return e;
  }

  function notify(e: Entry) {
    for (const l of e.listeners) l();
  }

  return {
    /** The count, or `fallback` for someone nobody is listening for yet. */
    get(userId: string, fallback = 0): number {
      return entries.get(userId)?.count ?? fallback;
    },

    /** The server's count at render time wins over whatever was live. */
    seed(userId: string, count: number) {
      const e = entry(userId);
      if (e.count === count) return;
      e.count = count;
      notify(e);
    },

    set(userId: string, count: number) {
      this.seed(userId, count);
    },

    /** Re-render hook for useSyncExternalStore. Returns the unsubscribe. */
    subscribe(userId: string, listener: () => void): () => void {
      const e = entry(userId);
      e.listeners.add(listener);
      return () => {
        e.listeners.delete(listener);
      };
    },

    /**
     * A bell is on screen: make sure one channel is open for this person.
     * Returns the release; the channel closes when the last bell releases.
     */
    acquire(userId: string): () => void {
      const e = entry(userId);
      e.refs += 1;
      if (e.refs === 1 && !e.close) {
        e.close = open(userId, () => {
          e.count += 1;
          notify(e);
        });
      }
      let released = false;
      return () => {
        if (released) return;
        released = true;
        e.refs -= 1;
        if (e.refs === 0 && e.close) {
          e.close();
          e.close = null;
        }
      };
    },

    /** How many channels are open right now (tests and debugging). */
    openChannels(): number {
      let n = 0;
      for (const e of entries.values()) if (e.close) n += 1;
      return n;
    },
  };
}

export type UnreadStore = ReturnType<typeof createUnreadStore>;
