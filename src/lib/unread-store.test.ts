import { describe, expect, it, vi } from "vitest";
import { createUnreadStore } from "./unread-store";

function fakeOpener() {
  const open = vi.fn((userId: string, onNew: () => void) => {
    handlers.set(userId, onNew);
    return () => {
      closed.push(userId);
      handlers.delete(userId);
    };
  });
  const handlers = new Map<string, () => void>();
  const closed: string[] = [];
  return { open, handlers, closed, arrive: (userId: string) => handlers.get(userId)?.() };
}

describe("unread store", () => {
  it("two bells for one person share one channel, closed by the last to leave", () => {
    const f = fakeOpener();
    const store = createUnreadStore(f.open);
    const releaseA = store.acquire("u1");
    const releaseB = store.acquire("u1");
    expect(f.open).toHaveBeenCalledTimes(1);
    expect(store.openChannels()).toBe(1);
    releaseA();
    expect(store.openChannels()).toBe(1);
    releaseB();
    expect(store.openChannels()).toBe(0);
    expect(f.closed).toEqual(["u1"]);
  });

  it("counts each new notification once, however many bells show it", () => {
    const f = fakeOpener();
    const store = createUnreadStore(f.open);
    const seen: number[] = [];
    store.subscribe("u1", () => seen.push(store.get("u1")));
    store.acquire("u1");
    store.acquire("u1");
    store.seed("u1", 2);
    f.arrive("u1");
    f.arrive("u1");
    expect(store.get("u1")).toBe(4);
    expect(seen).toEqual([2, 3, 4]);
  });

  it("keeps people apart", () => {
    const f = fakeOpener();
    const store = createUnreadStore(f.open);
    store.acquire("u1");
    store.acquire("u2");
    store.seed("u1", 1);
    f.arrive("u2");
    expect(store.get("u1")).toBe(1);
    expect(store.get("u2")).toBe(1);
    expect(f.open).toHaveBeenCalledTimes(2);
  });

  it("the server's count at render replaces the live one, and opening the inbox clears it", () => {
    const f = fakeOpener();
    const store = createUnreadStore(f.open);
    store.acquire("u1");
    f.arrive("u1");
    f.arrive("u1");
    store.seed("u1", 5); // a fresh page render knows better
    expect(store.get("u1")).toBe(5);
    store.set("u1", 0);
    expect(store.get("u1")).toBe(0);
    expect(store.get("nobody", 7)).toBe(7);
  });

  it("releasing twice is harmless, and a new bell reopens the channel", () => {
    const f = fakeOpener();
    const store = createUnreadStore(f.open);
    const release = store.acquire("u1");
    release();
    release();
    expect(store.openChannels()).toBe(0);
    store.acquire("u1");
    expect(f.open).toHaveBeenCalledTimes(2);
    expect(store.openChannels()).toBe(1);
  });
});
