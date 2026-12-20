/**
 * Proves the test database is real and usable: every migration and the
 * demo seed applied, the API answers, and a test can build its own world.
 * The full "who can see and do what" suite builds on these helpers.
 */
import { describe, expect, it } from "vitest";
import {
  adminClient,
  anonClient,
  createTestParty,
  createTestUser,
  rsvp,
} from "../support/supabase";

describe("the test database", () => {
  it("has the demo seed loaded", async () => {
    const { count: people } = await adminClient()
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .in("username", ["potato_petey", "dpad_dana", "mario_maria"]);
    expect(people).toBe(3);

    // And a logged-out visitor can read a seeded party through the API.
    const { data: parties, error } = await anonClient()
      .from("events")
      .select("title, status")
      .eq("id", "e0000000-0000-0000-0000-000000000002");
    expect(error).toBeNull();
    expect(parties).toEqual([{ title: "Mario Kart & Deep Dish Night", status: "published" }]);
  });

  it("has every table the latest migrations add", async () => {
    const admin = adminClient();
    for (const table of ["blocks", "reports", "profile_private", "event_locations", "party_series"]) {
      const { error } = await admin.from(table).select("*", { head: true, count: "exact" });
      expect(error, `${table}: ${error?.message}`).toBeNull();
    }
    // join_mode arrives with the newest feature migration (00026).
    const { error } = await admin.from("events").select("join_mode").limit(1);
    expect(error).toBeNull();
  });
});

describe("fixtures: each test makes its own people and parties", () => {
  it("a new user gets a profile and a private row from the signup trigger", async () => {
    const user = await createTestUser("signup");
    const { data: profile } = await user.client
      .from("profiles")
      .select("username, onboarded")
      .eq("id", user.id)
      .single();
    expect(profile).toEqual({ username: user.username, onboarded: true });

    const { data: priv } = await user.client.from("profile_private").select("user_id, email_opt_in");
    expect(priv).toEqual([{ user_id: user.id, email_opt_in: true }]);
  });

  it("a new party opens its chat and keeps its street address private", async () => {
    const host = await createTestUser("host");
    const stranger = await createTestUser("stranger");
    const party = await createTestParty(host, { address: "9 Private Rd, Chicago, IL" });

    const { data: chat } = await adminClient()
      .from("conversations")
      .select("id")
      .eq("event_id", party.id);
    expect(chat).toHaveLength(1);

    // Public row: city only, no street address.
    const { data: pub } = await anonClient()
      .from("events")
      .select("address, area")
      .eq("id", party.id)
      .single();
    expect(pub).toEqual({ address: null, area: "Chicago, IL" });

    // Exact location: host yes, stranger and logged-out visitor no.
    const where = (c: ReturnType<typeof anonClient>) =>
      c.from("event_locations").select("address").eq("event_id", party.id);
    expect((await where(host.client)).data).toEqual([{ address: "9 Private Rd, Chicago, IL" }]);
    expect((await where(stranger.client)).data).toEqual([]);
    expect((await where(anonClient())).data ?? []).toEqual([]);
  });

  it("an RSVP works end to end: going, notified host, address unlocked", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);

    const { data: row, error } = await rsvp(guest, party.id, { message: "See you there" });
    expect(error).toBeNull();
    expect(row!.status).toBe("going");

    const { data: seen } = await guest.client
      .from("event_locations")
      .select("address")
      .eq("event_id", party.id);
    expect(seen).toEqual([{ address: "123 Test St, Chicago, IL" }]);

    const { data: inbox } = await host.client
      .from("notifications")
      .select("type, actor_id")
      .eq("event_id", party.id);
    expect(inbox).toEqual([{ type: "new_rsvp", actor_id: guest.id }]);
  });

  it("tests don't see each other's data", async () => {
    // A fresh user has no notifications, RSVPs or parties, whatever ran before.
    const user = await createTestUser("isolated");
    const { data: inbox } = await user.client.from("notifications").select("id");
    const { data: rsvps } = await user.client
      .from("event_attendees")
      .select("id")
      .eq("user_id", user.id);
    expect(inbox).toEqual([]);
    expect(rsvps).toEqual([]);
  });
});

describe("locked-down functions stay locked down", () => {
  it("a logged-out visitor can't call internal or signed-in-only functions", async () => {
    const anon = anonClient();
    for (const fn of ["host_party_views", "create_next_parties", "refresh_demo_parties"]) {
      const { error } = await anon.rpc(fn);
      expect(error, `${fn} should be refused for logged-out callers`).not.toBeNull();
    }
  });
});
