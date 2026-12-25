import { describe, expect, it } from "vitest";
import {
  ATTENDEE_COLUMNS,
  loadPresence,
  loadShowedUpCounts,
  presenceSignature,
  withPresence,
  type PresenceRow,
} from "./presence";

const here: PresenceRow = { event_id: "e1", user_id: "u1", checked_in_at: "2026-12-23T20:00:00Z", checked_in_by: "self" };
const otherParty: PresenceRow = { event_id: "e2", user_id: "u2", checked_in_at: "2026-12-23T20:05:00Z", checked_in_by: "host" };

describe("withPresence", () => {
  it("puts check-ins back on the matching guests of that party only", () => {
    const rows = [
      { user_id: "u1", status: "going" },
      { user_id: "u2", status: "going" },
    ];
    expect(withPresence("e1", rows, [here, otherParty])).toEqual([
      { user_id: "u1", status: "going", checked_in_at: here.checked_in_at, checked_in_by: "self" },
      { user_id: "u2", status: "going", checked_in_at: null, checked_in_by: null },
    ]);
  });

  it("leaves everyone not arrived when there is nothing to show", () => {
    expect(withPresence("e1", [{ user_id: "u1" }], [])).toEqual([
      { user_id: "u1", checked_in_at: null, checked_in_by: null },
    ]);
  });
});

describe("loadPresence / loadShowedUpCounts", () => {
  const client = (data: unknown, error: unknown = null) => ({
    calls: [] as [string, Record<string, unknown>][],
    rpc(fn: string, args: Record<string, unknown>) {
      this.calls.push([fn, args]);
      return Promise.resolve({ data, error });
    },
  });

  it("asks the database once, and not at all for no parties", async () => {
    const c = client([here]);
    expect(await loadPresence(c, [])).toEqual([]);
    expect(c.calls).toEqual([]);
    expect(await loadPresence(c, ["e1"])).toEqual([here]);
    expect(c.calls).toEqual([["party_presence", { p_events: ["e1"] }]]);
  });

  it("reads an error as nobody arrived", async () => {
    expect(await loadPresence(client(null, { message: "nope" }), ["e1"])).toEqual([]);
    expect((await loadShowedUpCounts(client(null, { message: "nope" }), ["u1"])).size).toBe(0);
  });

  it("turns counts into a map", async () => {
    const counts = await loadShowedUpCounts(client([{ user_id: "u1", parties: 3 }]), ["u1"]);
    expect(counts.get("u1")).toBe(3);
  });

  it("never lists the private columns", () => {
    expect(ATTENDEE_COLUMNS).not.toContain("checked_in");
    expect(ATTENDEE_COLUMNS).not.toContain("*");
  });
});

describe("presenceSignature", () => {
  const row = (event_id: string, user_id: string, checked_in_at: string): PresenceRow => ({
    event_id,
    user_id,
    checked_in_at,
    checked_in_by: "self",
  });

  it("is the same whatever order the rows arrive in", () => {
    const a = [row("e1", "u1", "t1"), row("e1", "u2", "t2")];
    const b = [row("e1", "u2", "t2"), row("e1", "u1", "t1")];
    expect(presenceSignature("e1", a)).toBe(presenceSignature("e1", b));
  });

  it("changes when someone arrives, leaves, or checks in again", () => {
    const before = presenceSignature("e1", [row("e1", "u1", "t1")]);
    expect(presenceSignature("e1", [row("e1", "u1", "t1"), row("e1", "u2", "t2")])).not.toBe(before);
    expect(presenceSignature("e1", [])).not.toBe(before);
    expect(presenceSignature("e1", [row("e1", "u1", "t9")])).not.toBe(before);
  });

  it("ignores other parties' check-ins", () => {
    expect(presenceSignature("e1", [row("e2", "u1", "t1")])).toBe("");
  });
});
