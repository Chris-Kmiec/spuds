/**
 * Who brought each new member (migration 00043): written once, only for new
 * members, only with real things, and private to the member.
 */
import { describe, expect, it } from "vitest";
import { anonClient, createTestParty, createTestUser, type TestUser } from "../support/supabase";
import { sql } from "../support/world";

const source = async (userId: string) =>
  (await sql<{ invited_by: string | null; first_event_id: string | null }>(
    `select invited_by, first_event_id from signup_sources where user_id = '${userId}'`,
  ))[0] ?? null;
const record = (user: TestUser, event: string, from: string | null) =>
  user.client.rpc("record_signup_source", { p_event: event, p_from: from });

describe("record_signup_source", () => {
  it("saves the first party and the inviter, once", async () => {
    const host = await createTestUser("host");
    const inviter = await createTestUser("inviter");
    const other = await createTestUser("other");
    const newbie = await createTestUser("newbie");
    const first = await createTestParty(host);
    const second = await createTestParty(host);

    expect((await record(newbie, first.id, inviter.username.toUpperCase())).error).toBeNull();
    expect(await source(newbie.id)).toEqual({ invited_by: inviter.id, first_event_id: first.id });

    // Later links change nothing.
    await record(newbie, second.id, other.username);
    expect(await source(newbie.id)).toEqual({ invited_by: inviter.id, first_event_id: first.id });
  });

  it("records the party alone when nobody invited them, and ignores a made-up or own username", async () => {
    const host = await createTestUser("host");
    const party = await createTestParty(host);
    const a = await createTestUser("a");
    await record(a, party.id, null);
    expect(await source(a.id)).toEqual({ invited_by: null, first_event_id: party.id });

    const b = await createTestUser("b");
    await record(b, party.id, "nobody_by_this_name");
    expect(await source(b.id)).toEqual({ invited_by: null, first_event_id: party.id });

    const c = await createTestUser("c");
    await record(c, party.id, c.username);
    expect(await source(c.id)).toEqual({ invited_by: null, first_event_id: party.id });
  });

  it("does nothing for someone who joined more than a week ago, or with nothing real", async () => {
    const host = await createTestUser("host");
    const party = await createTestParty(host);
    const old = await createTestUser("old");
    await sql(`update profiles set created_at = now() - interval '8 days' where id = '${old.id}'`);
    await record(old, party.id, host.username);
    expect(await source(old.id)).toBeNull();

    const fresh = await createTestUser("fresh");
    await record(fresh, "00000000-0000-4000-8000-000000000000", null);
    expect(await source(fresh.id)).toBeNull();
  });

  it("can't be used to learn about an invite-only party", async () => {
    const host = await createTestUser("host");
    const secret = await createTestParty(host, { visibility: "invite" });
    const snoop = await createTestUser("snoop");
    await record(snoop, secret.id, null);
    expect(await source(snoop.id)).toBeNull();
  });

  it("is private to the member and can't be written directly", async () => {
    const host = await createTestUser("host");
    const party = await createTestParty(host);
    const inviter = await createTestUser("inviter");
    const newbie = await createTestUser("newbie");
    await record(newbie, party.id, inviter.username);

    const mine = await newbie.client.from("signup_sources").select("invited_by").eq("user_id", newbie.id);
    expect(mine.data).toEqual([{ invited_by: inviter.id }]);
    for (const client of [inviter.client, host.client, anonClient()]) {
      const { data } = await client.from("signup_sources").select("*");
      expect((data ?? []).filter((r) => r.user_id === newbie.id)).toEqual([]);
    }
    const forge = await inviter.client.from("signup_sources").insert({ user_id: inviter.id, invited_by: host.id });
    expect(forge.error).not.toBeNull();
    const edit = await newbie.client.from("signup_sources").update({ invited_by: host.id }).eq("user_id", newbie.id).select();
    expect(edit.data ?? []).toEqual([]);
    expect((await anonClient().rpc("record_signup_source", { p_event: party.id, p_from: null })).error).not.toBeNull();
  });

  it("survives the inviter or the party being deleted", async () => {
    const host = await createTestUser("host");
    const party = await createTestParty(host);
    const inviter = await createTestUser("inviter");
    const newbie = await createTestUser("newbie");
    await record(newbie, party.id, inviter.username);
    expect((await inviter.client.rpc("delete_my_account", { p_username: inviter.username })).error).toBeNull();
    expect((await host.client.rpc("delete_my_account", { p_username: host.username })).error).toBeNull();
    expect(await source(newbie.id)).toEqual({ invited_by: null, first_event_id: null });
  });
});
