/**
 * Invite-only parties (migration 00039). The party, its guest list and its
 * address must be invisible to everyone except the host, people who opened
 * the host's invite link, and its guests; and knowing the party's id must
 * not be enough to see or join it.
 */
import { beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  anonClient,
  createTestParty,
  createTestUser,
  rsvp,
  type TestUser,
} from "../support/supabase";
import { sql } from "../support/world";
import type { SupabaseClient } from "@supabase/supabase-js";

let host: TestUser, invited: TestUser, going: TestUser, stranger: TestUser, follower: TestUser;
let party: Awaited<ReturnType<typeof createTestParty>>;
let code: string;

const redeem = (user: TestUser, eventId: string, c: string) =>
  user.client.rpc("redeem_party_invite", { p_event: eventId, p_code: c });

beforeAll(async () => {
  [host, invited, going, stranger, follower] = await Promise.all(
    ["host", "invited", "going", "stranger", "follower"].map((n) => createTestUser(n)),
  );
  party = await createTestParty(host, { visibility: "invite", title: "Secret Smash night" });
  const { data } = await host.client.from("event_invites").select("code").eq("event_id", party.id).single();
  code = data!.code;
  expect((await redeem(invited, party.id, code)).data).toBe(true);
  expect((await redeem(going, party.id, code)).data).toBe(true);
  expect((await rsvp(going, party.id)).error).toBeNull();
  // The follower follows the going guest: a public party would alert them.
  await follower.client.from("follows").insert({ follower_id: follower.id, following_id: going.id });
});

const outsiders = (): [string, SupabaseClient][] => [
  ["logged-out visitor", anonClient()],
  ["stranger", stranger.client],
  ["follower of a guest", follower.client],
];
const insiders = (): [string, SupabaseClient][] => [
  ["host", host.client],
  ["invited", invited.client],
  ["going guest", going.client],
];

describe("who can see an invite-only party", () => {
  it("the host, invited people and guests can; nobody else, even with its id", async () => {
    for (const [who, client] of insiders()) {
      const { data } = await client.from("events").select("id, title").eq("id", party.id);
      expect(data, who).toEqual([{ id: party.id, title: "Secret Smash night" }]);
    }
    for (const [who, client] of outsiders()) {
      const { data } = await client.from("events").select("*").eq("id", party.id);
      expect(data ?? [], who).toEqual([]);
    }
  });

  it("never turns up in a listing or a search for outsiders", async () => {
    for (const [who, client] of outsiders()) {
      const all = await client.from("events").select("id").eq("status", "published").limit(1000);
      expect((all.data ?? []).map((e) => e.id), who).not.toContain(party.id);
      const search = await client.from("events").select("id").ilike("title", "%Secret Smash%");
      expect(search.data ?? [], who).toEqual([]);
      const byHost = await client.from("events").select("id").eq("host_id", host.id);
      expect(byHost.data ?? [], who).toEqual([]);
    }
  });

  it("hides the guest list, address, chat and invitations from outsiders", async () => {
    for (const [who, client] of outsiders()) {
      for (const table of ["event_attendees", "event_locations", "event_invites", "event_invite_access", "conversations", "rsvp_notes"]) {
        const { data } = await client.from(table).select("*").eq("event_id", party.id);
        expect(data ?? [], `${who} / ${table}`).toEqual([]);
      }
      // Nor by coming at it from the guest's side.
      const viaGuest = await client.from("event_attendees").select("event_id").eq("user_id", going.id);
      expect((viaGuest.data ?? []).map((a) => a.event_id), who).not.toContain(party.id);
    }
  });

  it("shows invited people the guest list but not the address until they are going", async () => {
    const list = await invited.client.from("event_attendees").select("user_id").eq("event_id", party.id);
    expect(list.data).toEqual([{ user_id: going.id }]);
    const address = await invited.client.from("event_locations").select("address").eq("event_id", party.id);
    expect(address.data ?? []).toEqual([]);
    const mine = await going.client.from("event_locations").select("address").eq("event_id", party.id);
    expect(mine.data).toHaveLength(1);
  });
});

describe("the invite code", () => {
  it("can be read only by the host", async () => {
    for (const [who, client] of [...outsiders(), ["invited", invited.client], ["going guest", going.client]] as [string, SupabaseClient][]) {
      const { data } = await client.from("event_invites").select("code").eq("event_id", party.id);
      expect(data ?? [], who).toEqual([]);
    }
  });

  it("can't be written, guessed past, or used signed out", async () => {
    const forge = await stranger.client.from("event_invites").update({ code: "mine" }).eq("event_id", party.id).select();
    expect(forge.data ?? []).toEqual([]);
    const self = await stranger.client.from("event_invite_access").insert({ event_id: party.id, user_id: stranger.id });
    expect(self.error).not.toBeNull();
    expect((await redeem(stranger, party.id, "wrong-code")).data).toBe(false);
    expect((await redeem(stranger, party.id, "")).data).toBe(false);
    const anon = await anonClient().rpc("redeem_party_invite", { p_event: party.id, p_code: code });
    expect(anon.data ?? false).not.toBe(true);
    const { data } = await stranger.client.from("events").select("id").eq("id", party.id);
    expect(data ?? []).toEqual([]);
  });

  it("lets the host see who opened it", async () => {
    const { data } = await host.client.from("event_invite_access").select("user_id").eq("event_id", party.id);
    expect((data ?? []).map((r) => r.user_id).sort()).toEqual([invited.id, going.id].sort());
    // An invited person sees only their own row.
    const own = await invited.client.from("event_invite_access").select("user_id").eq("event_id", party.id);
    expect(own.data).toEqual([{ user_id: invited.id }]);
  });

  it("does nothing for a public party, or for someone the host has blocked", async () => {
    const open = await createTestParty(host);
    expect((await redeem(stranger, open.id, code)).data).toBe(false);

    const blocked = await createTestUser("blocked");
    await host.client.from("blocks").insert({ blocker_id: host.id, blocked_id: blocked.id });
    expect((await redeem(blocked, party.id, code)).data).toBe(false);
    const { data } = await blocked.client.from("events").select("id").eq("id", party.id);
    expect(data ?? []).toEqual([]);
  });

  it("can be reset by the host only; the old link dies, people already in stay in", async () => {
    const other = await createTestParty(host, { visibility: "invite" });
    const first = (await host.client.from("event_invites").select("code").eq("event_id", other.id).single()).data!.code;
    expect((await redeem(invited, other.id, first)).data).toBe(true);

    const notHost = await stranger.client.rpc("reset_party_invite", { p_event: other.id });
    expect(notHost.error?.message).toMatch(/Only the host/);

    const fresh = await host.client.rpc("reset_party_invite", { p_event: other.id });
    expect(fresh.error).toBeNull();
    expect(fresh.data).not.toBe(first);
    expect((await redeem(stranger, other.id, first)).data).toBe(false);
    expect((await redeem(stranger, other.id, fresh.data)).data).toBe(true);
    const still = await invited.client.from("events").select("id").eq("id", other.id);
    expect(still.data).toHaveLength(1);
  });
});

describe("joining", () => {
  it("is refused without an invitation, even with the party's id", async () => {
    const res = await rsvp(stranger, party.id);
    expect(res.error?.message).toMatch(/invite-only/);
    const { data } = await adminClient().from("event_attendees").select("id").eq("event_id", party.id).eq("user_id", stranger.id);
    expect(data).toEqual([]);
  });

  it("works for invited people, and combines with Request to join", async () => {
    expect((await rsvp(invited, party.id)).data?.status).toBe("going");

    const both = await createTestParty(host, { visibility: "invite", join_mode: "approval" });
    const c = (await host.client.from("event_invites").select("code").eq("event_id", both.id).single()).data!.code;
    expect((await rsvp(stranger, both.id)).error?.message).toMatch(/invite-only/);
    expect((await redeem(stranger, both.id, c)).data).toBe(true);
    expect((await rsvp(stranger, both.id)).data?.status).toBe("requested");
  });

  it("doesn't alert a guest's followers", async () => {
    const rows = await sql<{ n: string }>(
      `select count(*) as n from notifications where event_id = '${party.id}' and type = 'friend_going'`,
    );
    expect(Number(rows[0].n)).toBe(0);
    // The host still hears about their own guests.
    const mine = await sql<{ n: string }>(
      `select count(*) as n from notifications where event_id = '${party.id}' and type = 'new_rsvp' and user_id = '${host.id}'`,
    );
    expect(Number(mine[0].n)).toBeGreaterThan(0);
  });
});

describe("changing a party", () => {
  it("gets a code the moment it becomes invite-only, and disappears for outsiders", async () => {
    const p = await createTestParty(host);
    expect((await stranger.client.from("events").select("id").eq("id", p.id)).data).toHaveLength(1);
    expect((await host.client.from("event_invites").select("code").eq("event_id", p.id)).data).toEqual([]);

    await host.client.from("events").update({ visibility: "invite" }).eq("id", p.id);
    expect((await stranger.client.from("events").select("id").eq("id", p.id)).data ?? []).toEqual([]);
    expect((await host.client.from("event_invites").select("code").eq("event_id", p.id)).data).toHaveLength(1);
  });

  it("only the host can change who sees it, and only to a known value", async () => {
    const p = await createTestParty(host, { visibility: "invite" });
    const hack = await going.client.from("events").update({ visibility: "public" }).eq("id", p.id).select();
    expect(hack.data ?? []).toEqual([]);
    const bad = await host.client.from("events").update({ visibility: "secret" as never }).eq("id", p.id);
    expect(bad.error).not.toBeNull();
  });
});

describe("repeating invite-only parties", () => {
  it("the next one stays invite-only and last time's guests can see it", async () => {
    const start = new Date(Date.now() + 86_400_000);
    const p = await createTestParty(host, { visibility: "invite", title: "Weekly secret" });
    const c = (await host.client.from("event_invites").select("code").eq("event_id", p.id).single()).data!.code;
    await redeem(going, p.id, c);
    await rsvp(going, p.id);
    const { error } = await host.client.rpc("set_party_repeat", { p_event_id: p.id, p_frequency: "weekly" });
    expect(error).toBeNull();
    // Move it into the past so the job makes the next one.
    await adminClient()
      .from("events")
      .update({ start_time: new Date(start.getTime() - 3 * 86_400_000).toISOString(), end_time: new Date(start.getTime() - 3 * 86_400_000 + 3_600_000).toISOString() })
      .eq("id", p.id);
    await sql(`select create_next_parties()`);

    const next = await sql<{ id: string; visibility: string }>(
      `select id, visibility from events where series_id = (select series_id from events where id = '${p.id}') and id <> '${p.id}'`,
    );
    expect(next).toHaveLength(1);
    expect(next[0].visibility).toBe("invite");
    expect((await going.client.from("events").select("id").eq("id", next[0].id)).data).toHaveLength(1);
    expect((await stranger.client.from("events").select("id").eq("id", next[0].id)).data ?? []).toEqual([]);
  });
});
