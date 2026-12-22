import { describe, expect, it } from "vitest";
import { partyCrew } from "./crew";

const at = "2026-12-20T19:30:00Z";
const party = (attendees: Parameters<typeof partyCrew>[0]["attendees"]) => ({
  host_id: "host",
  attendees,
});

describe("partyCrew", () => {
  it("uses checked-in guests when the host took attendance", () => {
    const p = party([
      { user_id: "a", status: "going", checked_in_at: at, checked_in_by: "host" },
      { user_id: "b", status: "going", checked_in_at: null }, // no-show
      { user_id: "c", status: "going", checked_in_at: at, checked_in_by: "self" },
    ]);
    expect(partyCrew(p, "a")).toEqual({
      isMember: true,
      others: ["host", "c"],
      basis: "checked_in",
    });
    expect(partyCrew(p, "b").isMember).toBe(false);
  });

  it("keeps everyone confirmed when only guests checked themselves in", () => {
    // One guest tapped "I'm here"; the others forgot. Nobody is dropped.
    const p = party([
      { user_id: "a", status: "going", checked_in_at: at, checked_in_by: "self" },
      { user_id: "b", status: "going", checked_in_at: null },
      { user_id: "c", status: "going", checked_in_at: null },
    ]);
    expect(partyCrew(p, "b")).toEqual({ isMember: true, others: ["host", "a", "c"], basis: "going" });
  });

  it("falls back to confirmed guests when nobody was checked in", () => {
    const p = party([
      { user_id: "a", status: "going" },
      { user_id: "b", status: "going" },
    ]);
    expect(partyCrew(p, "b")).toEqual({
      isMember: true,
      others: ["host", "a"],
      basis: "going",
    });
  });

  it("leaves out waitlisted and cancelled RSVPs", () => {
    const p = party([
      { user_id: "a", status: "going" },
      { user_id: "w", status: "waitlist" },
      { user_id: "x", status: "cancelled", checked_in_at: at },
    ]);
    expect(partyCrew(p, "w").isMember).toBe(false);
    expect(partyCrew(p, "x").isMember).toBe(false);
    expect(partyCrew(p, "host").others).toEqual(["a"]);
  });

  it("isn't a member when signed out", () => {
    expect(partyCrew(party([{ user_id: "a", status: "going" }]), null)).toEqual({
      isMember: false,
      others: ["host", "a"],
      basis: "going",
    });
  });
});
