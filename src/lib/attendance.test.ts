import { describe, expect, it } from "vitest";
import { attendanceStats, isCheckInOpen } from "./attendance";

const start = "2026-12-20T19:00:00Z";
const end = "2026-12-20T23:00:00Z";
const at = (iso: string) => new Date(iso);

describe("isCheckInOpen", () => {
  it("is closed more than an hour before start", () =>
    expect(isCheckInOpen(start, end, at("2026-12-20T17:59:00Z"))).toBe(false));
  it("opens an hour before start", () =>
    expect(isCheckInOpen(start, end, at("2026-12-20T18:00:00Z"))).toBe(true));
  it("stays open a week after the end", () =>
    expect(isCheckInOpen(start, end, at("2026-12-27T23:00:00Z"))).toBe(true));
  it("closes after that", () =>
    expect(isCheckInOpen(start, end, at("2026-12-27T23:01:00Z"))).toBe(false));
  it("counts from start when there's no end time", () =>
    expect(isCheckInOpen(start, null, at("2026-12-27T19:01:00Z"))).toBe(false));
});

const going = (checked = false) => ({
  status: "going",
  checked_in_at: checked ? "2026-12-20T19:30:00Z" : null,
});

describe("attendanceStats", () => {
  it("is null when no attendance was taken", () => {
    expect(attendanceStats([{ attendees: [going(), going()] }]).rate).toBeNull();
  });

  it("only counts parties the host checked in", () => {
    const s = attendanceStats([
      { attendees: [going(true), going(true), going(), going()] },
      { attendees: [going(), going(), going()] }, // never tracked
    ]);
    expect(s).toEqual({ partiesTracked: 1, expected: 4, showedUp: 2, rate: 0.5 });
  });

  it("ignores waitlisted and cancelled rows", () => {
    const s = attendanceStats([
      {
        attendees: [
          going(true),
          { status: "waitlist", checked_in_at: null },
          { status: "cancelled", checked_in_at: "2026-12-20T19:30:00Z" },
        ],
      },
    ]);
    expect(s.rate).toBe(1);
  });
});
