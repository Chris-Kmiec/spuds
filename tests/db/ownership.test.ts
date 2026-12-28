/**
 * Every table people write to: you can change your own things, and never
 * anyone else's. Also the few fields that aren't yours to set even on your
 * own rows (featured parties, clan roles).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestParty, createTestUser, type TestUser } from "../support/supabase";

let owner: TestUser;
let other: TestUser;
beforeAll(async () => {
  [owner, other] = await Promise.all([createTestUser("owner"), createTestUser("other")]);
});

describe("profiles", () => {
  it("you can edit your own, not someone else's, and not while logged out", async () => {
    expect((await owner.client.from("profiles").update({ bio: "mine" }).eq("id", owner.id).select()).data).toHaveLength(1);
    for (const client of [other.client, anonClient()]) {
      const { data } = await client.from("profiles").update({ bio: "hacked" }).eq("id", owner.id).select();
      expect(data ?? []).toEqual([]);
    }
    const { data } = await adminClient().from("profiles").select("bio").eq("id", owner.id).single();
    expect(data!.bio).toBe("mine");
  });

  it("you can't delete a profile, take over another id, or take a username in use", async () => {
    expect((await other.client.from("profiles").delete().eq("id", owner.id).select()).data ?? []).toEqual([]);
    expect((await owner.client.from("profiles").delete().eq("id", owner.id).select()).data ?? []).toEqual([]);
    expect((await other.client.from("profiles").update({ id: owner.id }).eq("id", other.id)).error).not.toBeNull();
    expect((await other.client.from("profiles").update({ username: owner.username }).eq("id", other.id)).error).not.toBeNull();
  });

  it("gaming profiles follow the same rule", async () => {
    expect((await owner.client.from("gaming_profiles").upsert({ user_id: owner.id, favorite_games: ["Catan"] }, { onConflict: "user_id" })).error).toBeNull();
    expect((await other.client.from("gaming_profiles").update({ favorite_games: ["hacked"] }).eq("user_id", owner.id).select()).data ?? []).toEqual([]);
    expect((await other.client.from("gaming_profiles").insert({ user_id: owner.id })).error).not.toBeNull();
  });
});

describe("parties", () => {
  it("only the host can change, cancel or delete a party", async () => {
    const party = await createTestParty(owner);
    for (const client of [other.client, anonClient()]) {
      expect((await client.from("events").update({ title: "hacked", status: "cancelled" }).eq("id", party.id).select()).data ?? []).toEqual([]);
      expect((await client.from("events").delete().eq("id", party.id).select()).data ?? []).toEqual([]);
    }
    const { data } = await adminClient().from("events").select("title, status").eq("id", party.id).single();
    expect(data).toEqual({ title: party.title, status: "published" });
  });

  it("nobody can create a party in someone else's name, or hand theirs to someone else", async () => {
    const base = { title: "Forged", event_type: "gaming_party", games: ["x"], start_time: new Date(Date.now() + 86_400_000).toISOString() };
    expect((await other.client.from("events").insert({ ...base, host_id: owner.id })).error).not.toBeNull();
    expect((await anonClient().from("events").insert({ ...base, host_id: owner.id })).error).not.toBeNull();
    const mine = await createTestParty(other);
    expect((await other.client.from("events").update({ host_id: owner.id }).eq("id", mine.id)).error).not.toBeNull();
  });

  it("hosts can't feature their own party", async () => {
    const start = new Date(Date.now() + 86_400_000).toISOString();
    const { data: created } = await owner.client
      .from("events")
      .insert({ host_id: owner.id, title: "Look at me", event_type: "gaming_party", games: ["x"], start_time: start, featured: true })
      .select("id, featured")
      .single();
    expect(created!.featured).toBe(false);
    await owner.client.from("events").update({ featured: true }).eq("id", created!.id);
    const { data } = await adminClient().from("events").select("featured").eq("id", created!.id).single();
    expect(data!.featured).toBe(false);
    // Staff (service role) still can.
    await adminClient().from("events").update({ featured: true }).eq("id", created!.id);
    expect((await adminClient().from("events").select("featured").eq("id", created!.id).single()).data!.featured).toBe(true);
    // And an ordinary edit by the host doesn't undo it.
    await owner.client.from("events").update({ title: "Still featured" }).eq("id", created!.id);
    expect((await adminClient().from("events").select("featured").eq("id", created!.id).single()).data!.featured).toBe(true);
  });

  it("a party can only be hosted for a clan the host belongs to", async () => {
    const { data: clan } = await owner.client
      .from("communities")
      .insert({ creator_id: owner.id, name: `Clan ${owner.username}`, slug: `clan-${owner.username.replace(/_/g, "-")}` })
      .select("id")
      .single();
    // The owner can.
    const ok = await createTestParty(owner, { community_id: clan!.id });
    expect(ok.id).toBeTruthy();
    // A non-member can't, at creation or by editing later.
    const start = new Date(Date.now() + 86_400_000).toISOString();
    const sneaky = await other.client.from("events").insert({ host_id: other.id, title: "Not our clan", event_type: "gaming_party", games: ["x"], start_time: start, community_id: clan!.id });
    expect(sneaky.error).not.toBeNull();
    const mine = await createTestParty(other);
    expect((await other.client.from("events").update({ community_id: clan!.id }).eq("id", mine.id)).error).not.toBeNull();
    // After joining, they can.
    await other.client.from("community_members").insert({ community_id: clan!.id, user_id: other.id, role: "member" });
    expect((await other.client.from("events").update({ community_id: clan!.id }).eq("id", mine.id)).error).toBeNull();
  });

  it("repeat series can't be created or edited directly", async () => {
    expect((await owner.client.from("party_series").insert({ host_id: owner.id, frequency: "weekly" })).error).not.toBeNull();
    const party = await createTestParty(owner);
    await owner.client.rpc("set_party_repeat", { p_event_id: party.id, p_frequency: "weekly" });
    expect((await other.client.from("party_series").update({ active: false }).eq("host_id", owner.id).select()).data ?? []).toEqual([]);
    expect((await other.client.from("party_series").delete().eq("host_id", owner.id).select()).data ?? []).toEqual([]);
  });
});

describe("clans", () => {
  it("only the creator can edit or delete a clan", async () => {
    const slug = `own-${owner.username.replace(/_/g, "-")}`;
    const { data: clan } = await owner.client.from("communities").insert({ creator_id: owner.id, name: "Ours", slug }).select("id").single();
    expect((await other.client.from("communities").update({ name: "Theirs" }).eq("id", clan!.id).select()).data ?? []).toEqual([]);
    expect((await other.client.from("communities").delete().eq("id", clan!.id).select()).data ?? []).toEqual([]);
    expect((await other.client.from("communities").insert({ creator_id: owner.id, name: "Forged", slug: `${slug}-forged` })).error).not.toBeNull();
  });

  it("you join as a member: nobody can make themselves an owner or admin", async () => {
    const slug = `roles-${owner.username.replace(/_/g, "-")}`;
    const { data: clan } = await owner.client.from("communities").insert({ creator_id: owner.id, name: "Roles", slug }).select("id").single();
    for (const role of ["owner", "admin"]) {
      const { error } = await other.client.from("community_members").insert({ community_id: clan!.id, user_id: other.id, role });
      expect(error, role).not.toBeNull();
    }
    expect((await other.client.from("community_members").insert({ community_id: clan!.id, user_id: other.id, role: "member" })).error).toBeNull();
    // No promoting yourself afterwards, no adding or removing other people.
    expect((await other.client.from("community_members").update({ role: "owner" }).eq("community_id", clan!.id).eq("user_id", other.id).select()).data ?? []).toEqual([]);
    const third = await createTestUser("third");
    expect((await other.client.from("community_members").insert({ community_id: clan!.id, user_id: third.id, role: "member" })).error).not.toBeNull();
    expect((await other.client.from("community_members").delete().eq("community_id", clan!.id).eq("user_id", owner.id).select()).data ?? []).toEqual([]);
    const { data } = await adminClient().from("community_members").select("user_id, role").eq("community_id", clan!.id);
    expect(data!.sort((a, b) => a.role.localeCompare(b.role))).toEqual([
      { user_id: other.id, role: "member" },
      { user_id: owner.id, role: "owner" },
    ]);
  });
});

describe("follows", () => {
  it("you can only follow and unfollow as yourself", async () => {
    const a = await createTestUser("a");
    const b = await createTestUser("b");
    expect((await other.client.from("follows").insert({ follower_id: a.id, following_id: b.id })).error).not.toBeNull();
    expect((await a.client.from("follows").insert({ follower_id: a.id, following_id: b.id })).error).toBeNull();
    expect((await b.client.from("follows").delete().eq("follower_id", a.id).select()).data ?? []).toEqual([]);
    expect((await a.client.from("follows").insert({ follower_id: a.id, following_id: a.id })).error).not.toBeNull();
    expect((await anonClient().from("follows").insert({ follower_id: a.id, following_id: b.id })).error).not.toBeNull();
  });

  it("following someone twice is refused by the primary key, which the app treats as already following", async () => {
    const a = await createTestUser("a");
    const b = await createTestUser("b");
    expect((await a.client.from("follows").insert({ follower_id: a.id, following_id: b.id })).error).toBeNull();
    const { error } = await a.client.from("follows").insert({ follower_id: a.id, following_id: b.id });
    expect(error?.code).toBe("23505");
    const { count } = await adminClient().from("follows").select("*", { count: "exact", head: true }).eq("follower_id", a.id).eq("following_id", b.id);
    expect(count).toBe(1);
  });
});
