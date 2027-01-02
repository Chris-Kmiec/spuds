/**
 * Who can get into a conversation. Party chats carry door codes and
 * addresses, so membership has to come only from having a spot.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { adminClient, createTestParty, createTestUser, rsvp } from "../support/supabase";
import { buildWorld, everyone, type World } from "../support/world";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
});

const members = async (conversationId: string) =>
  ((await adminClient().from("conversation_participants").select("user_id").eq("conversation_id", conversationId)).data ?? []).map((p) => p.user_id);

describe("party chat", () => {
  it("nobody can add themselves, even knowing the chat's id", async () => {
    for (const [who, user] of everyone(w)) {
      if (who === "host" || who === "going guest") continue;
      const { error } = await user.client.from("conversation_participants").insert({ conversation_id: w.chatId, user_id: user.id });
      expect(error, `${who} adding themselves`).not.toBeNull();
      const { data } = await user.client.from("messages").select("content").eq("conversation_id", w.chatId);
      expect(data ?? [], who).toEqual([]);
    }
    expect((await members(w.chatId)).sort()).toEqual([w.host.id, w.going.id].sort());
  });

  it("a guest can't bring someone else in", async () => {
    const { error } = await w.going.client.from("conversation_participants").insert({ conversation_id: w.chatId, user_id: w.stranger.id });
    expect(error).not.toBeNull();
    expect(await members(w.chatId)).not.toContain(w.stranger.id);
  });

  it("someone who had a spot and lost it can't let themselves back in", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    await rsvp(guest, party.id);
    const { data: chat } = await adminClient().from("conversations").select("id").eq("event_id", party.id).single();
    expect(await members(chat!.id)).toContain(guest.id);
    // The host blocks them: off the guest list, out of the chat.
    await host.client.from("blocks").insert({ blocker_id: host.id, blocked_id: guest.id });
    expect(await members(chat!.id)).not.toContain(guest.id);
    const back = await guest.client.from("conversation_participants").insert({ conversation_id: chat!.id, user_id: guest.id });
    expect(back.error).not.toBeNull();
    const post = await guest.client.from("messages").insert({ conversation_id: chat!.id, sender_id: guest.id, content: "still here" });
    expect(post.error).not.toBeNull();
  });

  it.each(["waitlist", "cancelled"])("going from 'going' to '%s' gives up the chat", async (status) => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    await rsvp(guest, party.id);
    const { data: chat } = await adminClient().from("conversations").select("id").eq("event_id", party.id).single();
    await host.client.from("messages").insert({ conversation_id: chat!.id, sender_id: host.id, content: "door code is 1234" });
    const read = () => guest.client.from("messages").select("content").eq("conversation_id", chat!.id);
    expect((await read()).data).toHaveLength(1);
    await guest.client.from("event_attendees").update({ status }).eq("event_id", party.id).eq("user_id", guest.id);
    expect(await members(chat!.id)).not.toContain(guest.id);
    expect((await read()).data).toEqual([]);
  });

  it("nobody can post as someone else, or remove anyone", async () => {
    const asHost = await w.going.client.from("messages").insert({ conversation_id: w.chatId, sender_id: w.host.id, content: "party is cancelled, go home" });
    expect(asHost.error).not.toBeNull();
    const kick = await w.going.client.from("conversation_participants").delete().eq("conversation_id", w.chatId).eq("user_id", w.host.id).select();
    expect(kick.data ?? []).toEqual([]);
    const wipe = await w.going.client.from("messages").delete().eq("conversation_id", w.chatId).select();
    expect(wipe.data ?? []).toEqual([]);
    const edit = await w.going.client.from("messages").update({ content: "edited" }).eq("conversation_id", w.chatId).select();
    expect(edit.data ?? []).toEqual([]);
  });

  it("nobody can make a second chat for a party, or a party chat by hand", async () => {
    const dmOnParty = await w.stranger.client.from("conversations").insert({ id: crypto.randomUUID(), type: "dm", event_id: w.party.id });
    expect(dmOnParty.error).not.toBeNull();
    const fake = await w.stranger.client.from("conversations").insert({ id: crypto.randomUUID(), type: "event" });
    expect(fake.error).not.toBeNull();
  });
});

describe("direct messages", () => {
  async function startDm(a: World["host"], b: World["host"]) {
    const id = crypto.randomUUID();
    const steps = [
      await a.client.from("conversations").insert({ id, type: "dm" }),
      await a.client.from("conversation_participants").insert({ conversation_id: id, user_id: a.id }),
      await a.client.from("conversation_participants").insert({ conversation_id: id, user_id: b.id }),
    ];
    return { id, errors: steps.map((s) => s.error?.message ?? null) };
  }

  it("two people can start one, the way the app does", async () => {
    const a = await createTestUser("a");
    const b = await createTestUser("b");
    const { id, errors } = await startDm(a, b);
    expect(errors).toEqual([null, null, null]);
    expect((await members(id)).sort()).toEqual([a.id, b.id].sort());
    expect((await a.client.from("messages").insert({ conversation_id: id, sender_id: a.id, content: "hi" })).error).toBeNull();
    expect((await b.client.from("messages").select("content").eq("conversation_id", id)).data).toEqual([{ content: "hi" }]);
  });

  it("stay between two people: no third person, invited or not", async () => {
    const a = await createTestUser("a");
    const b = await createTestUser("b");
    const c = await createTestUser("c");
    const { id } = await startDm(a, b);
    await a.client.from("messages").insert({ conversation_id: id, sender_id: a.id, content: "just us" });
    const invite = await a.client.from("conversation_participants").insert({ conversation_id: id, user_id: c.id });
    expect(invite.error).not.toBeNull();
    const barge = await c.client.from("conversation_participants").insert({ conversation_id: id, user_id: c.id });
    expect(barge.error).not.toBeNull();
    expect((await c.client.from("messages").select("content").eq("conversation_id", id)).data ?? []).toEqual([]);
  });

  it("can't be sent into without being a participant", async () => {
    const a = await createTestUser("a");
    const b = await createTestUser("b");
    const { id } = await startDm(a, b);
    const { error } = await w.stranger.client.from("messages").insert({ conversation_id: id, sender_id: w.stranger.id, content: "hello?" });
    expect(error).not.toBeNull();
  });

  it("stop working across a block, in both directions", async () => {
    const a = await createTestUser("a");
    const b = await createTestUser("b");
    const { id } = await startDm(a, b);
    await a.client.from("blocks").insert({ blocker_id: a.id, blocked_id: b.id });
    for (const sender of [a, b]) {
      const { error } = await sender.client.from("messages").insert({ conversation_id: id, sender_id: sender.id, content: "hi" });
      expect(error?.message).toContain("can't message");
    }
  });
});
