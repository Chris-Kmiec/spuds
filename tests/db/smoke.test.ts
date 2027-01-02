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
      .eq("id", "e0000000-0000-0000-0000-000000000001");
    expect(error).toBeNull();
    expect(parties).toEqual([{ title: "Smash Ultimate Weekly #42", status: "published" }]);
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

  it("a new party opens its chat", async () => {
    const host = await createTestUser("host");
    const party = await createTestParty(host);

    const { data: chat } = await adminClient()
      .from("conversations")
      .select("id")
      .eq("event_id", party.id);
    expect(chat).toHaveLength(1);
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
});
