/**
 * The founder's numbers (migration 00045): admins only, real people only,
 * and counted the way the launch plan defines them.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestParty, createTestUser, rsvp, type TestUser } from "../support/supabase";
import { sql } from "../support/world";

type Week = {
  week_start: string;
  signups: number;
  invited_signups: number;
  parties_posted: number;
  rsvps: number;
  checked_in: number;
  parties_with_3_in: number;
};

let boss: TestUser;
beforeAll(async () => {
  boss = await createTestUser("boss");
  await sql(`insert into app_admins (user_id) values ('${boss.id}')`);
});
const weeks = async () => {
  const { data, error } = await boss.client.rpc("admin_weekly_numbers", { p_weeks: 4 });
  if (error) throw new Error(error.message);
  return data as Week[];
};

describe("who may see the numbers", () => {
  it("only an admin", async () => {
    const user = await createTestUser("member");
    for (const fn of ["admin_weekly_numbers", "admin_totals"]) {
      expect((await user.client.rpc(fn)).error?.message, fn).toMatch(/Only an admin/);
      expect((await anonClient().rpc(fn)).error, fn).not.toBeNull();
    }
    expect((await boss.client.rpc("admin_totals")).error).toBeNull();
  });
});

describe("admin_weekly_numbers", () => {
  it("returns the weeks asked for, newest first, starting on Mondays", async () => {
    const rows = await weeks();
    expect(rows).toHaveLength(4);
    for (const r of rows) expect(new Date(`${r.week_start}T12:00:00Z`).getUTCDay()).toBe(1);
    expect(rows[0].week_start > rows[1].week_start).toBe(true);
    const many = await boss.client.rpc("admin_weekly_numbers", { p_weeks: 500 });
    expect(many.data).toHaveLength(52);
  });

  it("counts this week's signups, parties, RSVPs, check-ins and invited signups", async () => {
    const host = await createTestUser("host");
    const guests = await Promise.all(["g1", "g2", "g3"].map((n) => createTestUser(n)));
    const party = await createTestParty(host, { capacity: 6 });
    await createTestParty(host, { status: "draft" }); // drafts aren't "posted"
    for (const g of guests) await rsvp(g, party.id);
    await guests[0].client.rpc("record_signup_source", { p_event: party.id, p_from: host.username });
    await guests[1].client.rpc("record_signup_source", { p_event: party.id, p_from: null });
    // The party happens (earlier today) and all three are checked in.
    await adminClient()
      .from("events")
      .update({ start_time: new Date(Date.now() - 2 * 3_600_000).toISOString(), end_time: new Date(Date.now() - 3_600_000).toISOString() })
      .eq("id", party.id);
    const { data: rows } = await adminClient().from("event_attendees").select("id").eq("event_id", party.id);
    for (const row of rows ?? []) {
      const res = await host.client.rpc("set_attendance", { p_attendee_id: row.id, p_present: true });
      expect(res.error).toBeNull();
    }

    // Absolute floors, not before-and-after differences: other test files
    // delete accounts while this runs, which can only lower the totals by
    // their own rows, never by the ones made here.
    const after = (await weeks())[0];
    expect(after.signups).toBeGreaterThanOrEqual(4);
    expect(after.parties_posted).toBeGreaterThanOrEqual(1);
    expect(after.rsvps).toBeGreaterThanOrEqual(3);
    expect(after.checked_in).toBeGreaterThanOrEqual(3);
    expect(after.invited_signups).toBeGreaterThanOrEqual(1);
    expect(after.parties_with_3_in).toBeGreaterThanOrEqual(1);
  });

  it("leaves demo accounts and demo parties out", async () => {
    // The seed has ten demo parties with RSVPs between demo accounts; with
    // only those, every count that could include them must be zero for the
    // weeks before any test ran.
    const rows = await sql<{ n: string }>(
      `select count(*) as n from event_attendees a join events e on e.id = a.event_id where e.demo`,
    );
    expect(Number(rows[0].n)).toBeGreaterThan(0);
    const old = (await weeks())[3];
    expect(old.rsvps).toBe(0);
    expect(old.parties_posted).toBe(0);
    expect(old.signups).toBe(0);
  });
});

describe("admin_totals", () => {
  it("gives totals and the top inviters by name", async () => {
    const inviter = await createTestUser("inviter", { displayName: "Ivy Inviter" });
    const host = await createTestUser("host");
    const party = await createTestParty(host);
    for (const n of ["a", "b"]) {
      const u = await createTestUser(n);
      await u.client.rpc("record_signup_source", { p_event: party.id, p_from: inviter.username });
    }
    const { data } = await boss.client.rpc("admin_totals");
    const totals = data as {
      members: number;
      hosts: number;
      upcoming_parties: number;
      repeat_guests: number;
      open_reports: number;
      top_inviters: { username: string; name: string; brought: number }[];
    };
    expect(totals.members).toBeGreaterThan(3);
    expect(totals.hosts).toBeGreaterThan(0);
    expect(totals.upcoming_parties).toBeGreaterThan(0);
    expect(typeof totals.repeat_guests).toBe("number");
    expect(typeof totals.open_reports).toBe("number");
    expect(totals.top_inviters.length).toBeLessThanOrEqual(10);
    expect(totals.top_inviters).toContainEqual({ username: inviter.username, name: "Ivy Inviter", brought: 2 });
  });
});
