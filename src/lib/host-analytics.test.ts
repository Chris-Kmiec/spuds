import { describe, expect, it } from "vitest";
import {
  formatPercent,
  hostAnalytics,
  rsvpCount,
  rsvpRate,
} from "./host-analytics";

const a = (user_id: string, status = "going") => ({ user_id, status });

describe("rsvpCount", () => {
  it("counts going and waitlist, not cancelled", () => {
    expect(rsvpCount([a("1"), a("2", "waitlist"), a("3", "cancelled")])).toBe(
      2,
    );
  });

  it("counts requests to join, answered or not", () => {
    expect(
      rsvpCount([a("1", "requested"), a("2", "declined"), a("3", "cancelled")]),
    ).toBe(2);
  });
});

describe("rsvpRate", () => {
  it("is null without views", () => expect(rsvpRate(3, 0)).toBeNull());
  it("divides rsvps by viewers", () => expect(rsvpRate(2, 8)).toBe(0.25));
  it("caps at 100%", () => expect(rsvpRate(5, 2)).toBe(1));
});

describe("hostAnalytics", () => {
  const parties = [
    { id: "p1", attendees: [a("x"), a("y"), a("z", "cancelled")] },
    { id: "p2", attendees: [a("x"), a("w", "waitlist")] },
    { id: "old", attendees: [a("y"), a("q")] }, // predates view tracking
  ];
  const views = new Map([
    ["p1", 10],
    ["p2", 10],
  ]);

  it("totals viewers and rsvps", () => {
    const r = hostAnalytics(parties, views);
    expect(r.viewers).toBe(20);
    expect(r.rsvps).toBe(6);
  });

  it("computes RSVP rate only over parties with tracked views", () => {
    expect(hostAnalytics(parties, views).rsvpRate).toBe(4 / 20);
  });

  it("counts repeat guests among people who were going", () => {
    const r = hostAnalytics(parties, views);
    // going guests: x (2), y (2), q (1); w waitlisted, z cancelled
    expect(r.guests).toBe(3);
    expect(r.repeatGuests).toBe(2);
    expect(r.repeatRate).toBeCloseTo(2 / 3);
  });

  it("handles a host with nothing yet", () => {
    const r = hostAnalytics([], new Map());
    expect(r).toMatchObject({
      viewers: 0,
      rsvps: 0,
      rsvpRate: null,
      repeatRate: null,
    });
  });
});

describe("formatPercent", () => {
  it("rounds", () => expect(formatPercent(0.256)).toBe("26%"));
  it("dashes null", () => expect(formatPercent(null)).toBe("—"));
});
