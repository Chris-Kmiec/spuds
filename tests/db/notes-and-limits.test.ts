import { beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestParty, createTestUser, rsvp } from "../support/supabase";
import { buildWorld, everyone, type World } from "../support/world";

describe("the note a guest writes to the host", () => {
  let w: World;
  beforeAll(async () => {
    w = await buildWorld(); // each guest wrote "hi from <role>"
  });

  it("never appears on the public guest list", async () => {
    for (const client of [anonClient(), w.stranger.client, w.going.client, w.host.client]) {
      const { data } = await client.from("event_attendees").select("user_id, message").eq("event_id", w.party.id);
      expect(data!.length).toBeGreaterThan(0);
      expect(data!.every((r) => r.message === null)).toBe(true);
    }
  });

  it("is readable by the host (all of them) and by its author (their own), and nobody else", async () => {
    const notes = (c: typeof w.host.client) => c.from("rsvp_notes").select("user_id, message").eq("event_id", w.party.id);
    const all = (await notes(w.host.client)).data!;
    expect(all.map((n) => n.message).sort()).toEqual(["hi from declined", "hi from going", "hi from requested", "hi from waitlisted"]);
    for (const [who, user] of everyone(w)) {
      if (who === "host") continue;
      const { data } = await notes(user.client);
      const wroteOne = ["going guest", "waitlisted guest", "requested guest", "declined guest"].includes(who);
      expect(data ?? [], who).toEqual(wroteOne ? [{ user_id: user.id, message: `hi from ${who.split(" ")[0]}` }] : []);
    }
    expect((await notes(anonClient())).data ?? []).toEqual([]);
  });

  it("can't be written or deleted directly, by anyone", async () => {
    for (const [who, user] of everyone(w)) {
      const ins = await user.client.from("rsvp_notes").insert({ event_id: w.party.id, user_id: user.id, message: "forged" });
      expect(ins.error, who).not.toBeNull();
      const upd = await user.client.from("rsvp_notes").update({ message: "edited" }).eq("event_id", w.party.id).select();
      expect(upd.error ?? upd.data, who).not.toEqual(expect.arrayContaining([expect.anything()]));
      const del = await user.client.from("rsvp_notes").delete().eq("event_id", w.party.id).select();
      expect(del.error ?? del.data, who).not.toEqual(expect.arrayContaining([expect.anything()]));
    }
    const { count } = await adminClient().from("rsvp_notes").select("*", { count: "exact", head: true }).eq("event_id", w.party.id);
    expect(count).toBe(4);
  });

  it("follows the RSVP: changed by re-saving, kept by other updates, cleared by an empty note", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    const note = async () => (await host.client.from("rsvp_notes").select("message").eq("event_id", party.id)).data;
    const save = (message: string) =>
      guest.client.from("event_attendees").upsert({ event_id: party.id, user_id: guest.id, status: "going", guests: 0, message }, { onConflict: "event_id,user_id" });

    await save("First timer");
    expect(await note()).toEqual([{ message: "First timer" }]);
    await save("Bringing snacks");
    expect(await note()).toEqual([{ message: "Bringing snacks" }]);
    // Cancelling doesn't touch it.
    await guest.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", guest.id);
    expect(await note()).toEqual([{ message: "Bringing snacks" }]);
    await save("");
    expect(await note()).toEqual([]);
  });

  it("isn't saved when the RSVP itself is refused", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    await adminClient().from("events").update({ status: "cancelled" }).eq("id", party.id);
    expect((await rsvp(guest, party.id, { message: "let me in" })).error).not.toBeNull();
    const { count } = await adminClient().from("rsvp_notes").select("*", { count: "exact", head: true }).eq("event_id", party.id);
    expect(count).toBe(0);
  });
});

describe("limits on what can be stored", () => {
  it("usernames stay lowercase letters, numbers and underscores", async () => {
    const user = await createTestUser("namer");
    for (const username of ["Has Space", "UPPER", "ab", "x".repeat(40), "semi;colon", "émile"]) {
      const { error } = await user.client.from("profiles").update({ username }).eq("id", user.id);
      expect(error, username).not.toBeNull();
    }
    const ok = `fine_${user.username.slice(-8)}`;
    expect((await user.client.from("profiles").update({ username: ok }).eq("id", user.id)).error).toBeNull();
  });

  it("oversized text is refused; what the forms allow still fits", async () => {
    const user = await createTestUser("writer");
    const party = await createTestParty(user);
    const long = (n: number) => "x".repeat(n);
    expect((await user.client.from("profiles").update({ bio: long(200_000) }).eq("id", user.id)).error).not.toBeNull();
    expect((await user.client.from("profiles").update({ display_name: long(500) }).eq("id", user.id)).error).not.toBeNull();
    expect((await user.client.from("events").update({ title: long(50_000) }).eq("id", party.id)).error).not.toBeNull();
    expect((await user.client.from("events").update({ description: long(100_000) }).eq("id", party.id)).error).not.toBeNull();
    expect((await user.client.from("events").update({ capacity: 1_000_000 }).eq("id", party.id)).error).not.toBeNull();
    expect((await user.client.from("events").update({ price: -5 }).eq("id", party.id)).error).not.toBeNull();
    expect((await user.client.from("events").update({ games: Array.from({ length: 500 }, (_, i) => `g${i}`) }).eq("id", party.id)).error).not.toBeNull();
    // The forms' own maximums: title 80, description 2000, bio 300, name 50.
    expect((await user.client.from("events").update({ title: long(80), description: long(2000), capacity: 200 }).eq("id", party.id)).error).toBeNull();
    expect((await user.client.from("profiles").update({ bio: long(300), display_name: long(50) }).eq("id", user.id)).error).toBeNull();
  });
});
