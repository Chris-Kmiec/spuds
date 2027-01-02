import { describe, expect, it } from "vitest";
import { hostCanStillAct, splitParties, visiblePast } from "./host-dashboard";

const now = new Date("2026-06-15T12:00:00Z");
const H = 60 * 60 * 1000;
const D = 24 * H;
const party = (daysAgoStart: number, status = "published", endOffsetHours = 3) => {
  const start = new Date(now.getTime() - daysAgoStart * D);
  return {
    id: `p${daysAgoStart}`,
    status,
    start_time: start.toISOString(),
    end_time: new Date(start.getTime() + endOffsetHours * H).toISOString(),
  };
};

describe("splitParties", () => {
  it("puts published future parties in upcoming and started or finished ones in past", () => {
    const future = party(-2);
    const started = party(0.1);
    const done = party(10, "completed");
    const draft = party(-3, "draft");
    const cancelledFuture = party(-1, "cancelled");
    const { upcoming, past } = splitParties([future, started, done, draft, cancelledFuture], now);
    expect(upcoming.map((e) => e.id)).toEqual([future.id]);
    expect(past.map((e) => e.id)).toEqual([started.id, done.id]);
  });
});

describe("hostCanStillAct", () => {
  it("is true inside the check-in window and false outside it or when cancelled", () => {
    expect(hostCanStillAct(party(0.1), now)).toBe(true); // started today
    expect(hostCanStillAct(party(6), now)).toBe(true); // ended 6 days ago
    expect(hostCanStillAct(party(8), now)).toBe(false); // ended 8 days ago
    expect(hostCanStillAct(party(0.1, "cancelled"), now)).toBe(false);
  });
});

describe("visiblePast", () => {
  // Newest first, like the dashboard orders them.
  const old = Array.from({ length: 25 }, (_, i) => party(10 + i));

  it("shows the first `limit` parties and keeps their order", () => {
    const shown = visiblePast(old, { limit: 20, now });
    expect(shown).toHaveLength(20);
    expect(shown.map((e) => e.id)).toEqual(old.slice(0, 20).map((e) => e.id));
  });

  it("never hides a party the host can still act on, wherever it sits", () => {
    // Started 40 days ago but ended two days ago: deep in the list, still open.
    const longParty = { ...party(40), end_time: new Date(now.getTime() - 2 * D).toISOString() };
    const shown = visiblePast([...old, longParty], { limit: 20, now });
    expect(shown).toHaveLength(21);
    expect(shown.at(-1)!.id).toBe(longParty.id);
  });

  it("shows everything when asked", () => {
    expect(visiblePast(old, { showAll: true, limit: 20, now })).toHaveLength(25);
  });

  it("shows a short list whole", () => {
    expect(visiblePast(old.slice(0, 3), { limit: 20, now })).toHaveLength(3);
  });
});
