/**
 * Deleting your own account (migration 00040): what goes, what stays, who
 * is told, and that nobody can delete anyone else.
 */
import { describe, expect, it } from "vitest";
import {
  adminClient,
  anonClient,
  createTestParty,
  createTestUser,
  rsvp,
} from "../support/supabase";
import { sql } from "../support/world";

const count = async (query: string) => Number((await sql<{ n: string }>(query))[0].n);

describe("delete_my_account", () => {
  it("needs a signed-in person and their own username, retyped", async () => {
    const user = await createTestUser("keeper");
    const other = await createTestUser("other");

    const anon = await anonClient().rpc("delete_my_account", { p_username: user.username });
    expect(anon.error).not.toBeNull();

    const wrong = await user.client.rpc("delete_my_account", { p_username: "not_me" });
    expect(wrong.error?.message).toMatch(/Type your username exactly/);
    const empty = await user.client.rpc("delete_my_account", { p_username: "" });
    expect(empty.error?.message).toMatch(/Type your username exactly/);

    // Typing someone else's username deletes nobody: not them, not you.
    const theirs = await user.client.rpc("delete_my_account", { p_username: other.username });
    expect(theirs.error?.message).toMatch(/Type your username exactly/);
    expect(await count(`select count(*) as n from profiles where id in ('${user.id}', '${other.id}')`)).toBe(2);
  });

  it("removes everything of theirs, keeps reports, and leaves other people's things alone", async () => {
    const leaver = await createTestUser("leaver", { displayName: "Lee Leaver" });
    const host = await createTestUser("host");
    const friend = await createTestUser("friend");

    // The leaver as a guest, reviewer, chatter, follower, blocker, reporter.
    const party = await createTestParty(host);
    await rsvp(leaver, party.id, { message: "See you there" });
    await rsvp(friend, party.id);
    const { data: convo } = await adminClient().from("conversations").select("id").eq("event_id", party.id).single();
    expect((await leaver.client.from("messages").insert({ conversation_id: convo!.id, sender_id: leaver.id, content: "hello from leaver" })).error).toBeNull();
    expect((await friend.client.from("messages").insert({ conversation_id: convo!.id, sender_id: friend.id, content: "hello from friend" })).error).toBeNull();
    await leaver.client.from("follows").insert({ follower_id: leaver.id, following_id: friend.id });
    await friend.client.from("follows").insert({ follower_id: friend.id, following_id: leaver.id });
    const blocked = await createTestUser("blocked");
    await leaver.client.from("blocks").insert({ blocker_id: leaver.id, blocked_id: blocked.id });
    await leaver.client.from("reports").insert({ reporter_id: leaver.id, reported_user_id: blocked.id, reason: "spam", details: "kept after I go" });
    await friend.client.from("reports").insert({ reporter_id: friend.id, reported_user_id: leaver.id, reason: "other", details: "about the leaver" });
    await leaver.client.from("gaming_profiles").upsert({ user_id: leaver.id, favorite_games: ["Catan"] });
    await leaver.client.from("profile_private").upsert({ user_id: leaver.id, latitude: 42.33, longitude: -83.05 }, { onConflict: "user_id" });

    const { error } = await leaver.client.rpc("delete_my_account", { p_username: `  ${leaver.username.toUpperCase()} ` });
    expect(error).toBeNull();

    for (const [table, column] of [
      ["profiles", "id"],
      ["gaming_profiles", "user_id"],
      ["profile_private", "user_id"],
      ["event_attendees", "user_id"],
      ["rsvp_notes", "user_id"],
      ["messages", "sender_id"],
      ["follows", "follower_id"],
      ["follows", "following_id"],
      ["blocks", "blocker_id"],
      ["notifications", "user_id"],
      ["conversation_participants", "user_id"],
    ] as const) {
      expect(await count(`select count(*) as n from ${table} where ${column} = '${leaver.id}'`), `${table}.${column}`).toBe(0);
    }
    expect(await count(`select count(*) as n from auth.users where id = '${leaver.id}'`)).toBe(0);

    // Reports stay, detached from the account.
    const kept = await sql<{ details: string; reporter_id: string | null; reported_user_id: string | null }>(
      `select details, reporter_id, reported_user_id from reports where reporter_id = '${friend.id}' or reported_user_id = '${blocked.id}' order by details`,
    );
    expect(kept).toEqual([
      { details: "about the leaver", reporter_id: friend.id, reported_user_id: null },
      { details: "kept after I go", reporter_id: null, reported_user_id: blocked.id },
    ]);

    // Other people's things are untouched.
    expect(await count(`select count(*) as n from events where id = '${party.id}'`)).toBe(1);
    expect(await count(`select count(*) as n from event_attendees where event_id = '${party.id}' and user_id = '${friend.id}'`)).toBe(1);
    expect(await count(`select count(*) as n from messages where conversation_id = '${convo!.id}' and content = 'hello from friend'`)).toBe(1);
    expect(await count(`select count(*) as n from profiles where id in ('${host.id}', '${friend.id}', '${blocked.id}')`)).toBe(3);

    // And they can't sign back in.
    const again = await anonClient().auth.signInWithPassword({ email: leaver.email, password: leaver.password });
    expect(again.error).not.toBeNull();
  });

  it("a report still has to name a person or a party when it is filed", async () => {
    const user = await createTestUser("reporter");
    const empty = await user.client.from("reports").insert({ reporter_id: user.id, reason: "spam" });
    expect(empty.error?.message).toMatch(/needs a person or a party/);
  });

  it("tells guests of a deleted host's upcoming parties, but not past or cancelled ones", async () => {
    const host = await createTestUser("host", { displayName: "Hana Host" });
    const going = await createTestUser("going");
    const waiting = await createTestUser("waiting");
    const pastGuest = await createTestUser("past");

    const upcoming = await createTestParty(host, { title: "Friday Smash", capacity: 1 });
    await rsvp(going, upcoming.id);
    await rsvp(waiting, upcoming.id);
    const past = await createTestParty(host, { title: "Old night" });
    await rsvp(pastGuest, past.id);
    await adminClient()
      .from("events")
      .update({ start_time: new Date(Date.now() - 2 * 86_400_000).toISOString(), end_time: new Date(Date.now() - 2 * 86_400_000 + 3_600_000).toISOString() })
      .eq("id", past.id);

    expect((await host.client.rpc("delete_my_account", { p_username: host.username })).error).toBeNull();

    // The parties are gone with their addresses, guest lists and chats.
    expect(await count(`select count(*) as n from events where id in ('${upcoming.id}', '${past.id}')`)).toBe(0);
    expect(await count(`select count(*) as n from event_locations where event_id in ('${upcoming.id}', '${past.id}')`)).toBe(0);
    expect(await count(`select count(*) as n from conversations where event_id in ('${upcoming.id}', '${past.id}')`)).toBe(0);

    const notices = await sql<{ user_id: string; body: string; link: string }>(
      `select user_id, body, link from notifications where type = 'party_cancelled' and user_id in ('${going.id}', '${waiting.id}', '${pastGuest.id}')`,
    );
    expect(notices.map((n) => n.user_id).sort()).toEqual([going.id, waiting.id].sort());
    for (const n of notices) {
      expect(n.body).toMatch(/^Hana Host cancelled Friday Smash \(\w{3}, \w{3} \d{1,2}\)$/);
      expect(n.link).toBe("/discover");
    }
  });

  it("hands a clan to another member, and deletes one that is empty", async () => {
    const founder = await createTestUser("founder");
    const early = await createTestUser("early");
    const admin = await createTestUser("admin");

    const make = async (name: string) => {
      const slug = `${name}-${founder.username.slice(-8)}`;
      const { data, error } = await founder.client
        .from("communities")
        .insert({ creator_id: founder.id, name, slug })
        .select("id")
        .single();
      expect(error).toBeNull();
      return data!.id as string;
    };
    const busy = await make("busy");
    const lonely = await make("lonely");
    await early.client.from("community_members").insert({ community_id: busy, user_id: early.id, role: "member" });
    await admin.client.from("community_members").insert({ community_id: busy, user_id: admin.id, role: "member" });
    await adminClient().from("community_members").update({ role: "admin" }).eq("community_id", busy).eq("user_id", admin.id);

    expect((await founder.client.rpc("delete_my_account", { p_username: founder.username })).error).toBeNull();

    const clan = await sql<{ creator_id: string }>(`select creator_id from communities where id = '${busy}'`);
    expect(clan).toEqual([{ creator_id: admin.id }]); // the admin, though they joined later
    const members = await sql<{ user_id: string; role: string }>(
      `select user_id, role from community_members where community_id = '${busy}' order by joined_at`,
    );
    expect(members).toEqual([
      { user_id: early.id, role: "member" },
      { user_id: admin.id, role: "owner" },
    ]);
    expect(await count(`select count(*) as n from communities where id = '${lonely}'`)).toBe(0);
  });
});
