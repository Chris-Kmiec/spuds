/**
 * Live updates travel over Realtime Broadcast (migration 00053): the
 * database sends `notification` on `user:<id>` and `message` on
 * `conversation:<id>`. Both are private topics, so who may listen is a
 * select policy on realtime.messages. These cases prove the policy the two
 * ways Realtime uses it: the query Realtime runs when someone joins, and a
 * real websocket join against the local Realtime server.
 */
import { Client } from "pg";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { adminClient, createTestParty, createTestUser, rsvp } from "../support/supabase";
import { buildWorld, everyone, sql, type World } from "../support/world";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
});

/**
 * What Realtime does on a join: as role `authenticated` with the person's
 * claims and `realtime.topic` set, can they select a broadcast row on that
 * topic? Rolled back, so nothing is left behind.
 */
async function canJoin(userId: string, topic: string): Promise<boolean> {
  const url = process.env.TEST_DB_URL!;
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error("local only");
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query("begin");
    await db.query("select realtime.send('{\"probe\": true}'::jsonb, 'probe', $1, true)", [topic]);
    await db.query("set local role authenticated");
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: userId, role: "authenticated" }),
    ]);
    await db.query("select set_config('realtime.topic', $1, true)", [topic]);
    const { rows } = await db.query(
      "select count(*)::int as n from realtime.messages where topic = $1 and extension = 'broadcast'",
      [topic],
    );
    return rows[0].n > 0;
  } finally {
    await db.query("rollback").catch(() => undefined);
    await db.end();
  }
}

describe("who may listen (the policy Realtime checks on join)", () => {
  it("everyone may listen for their own notifications, nobody for anyone else's", async () => {
    for (const [who, user] of everyone(w)) {
      expect(await canJoin(user.id, `user:${user.id}`), `${who}, own topic`).toBe(true);
      expect(await canJoin(user.id, `user:${w.host.id}`), `${who}, the host's topic`).toBe(
        who === "host",
      );
    }
  });

  it("only the host and going guests may listen to the party chat", async () => {
    for (const [who, user] of everyone(w)) {
      const allowed = who === "host" || who === "going guest";
      expect(await canJoin(user.id, `conversation:${w.chatId}`), who).toBe(allowed);
    }
  });

  it("a made-up topic is refused, not an error", async () => {
    for (const topic of ["conversation:not-a-uuid", "conversation:", "user:", "anything", `conversation:${w.chatId}x`]) {
      expect(await canJoin(w.host.id, topic), topic).toBe(false);
    }
  });

  it("a guest who loses their spot can't listen any more", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    await rsvp(guest, party.id);
    const { data: chat } = await adminClient().from("conversations").select("id").eq("event_id", party.id).single();
    expect(await canJoin(guest.id, `conversation:${chat!.id}`)).toBe(true);
    // The host blocks them: off the guest list, out of the chat, off the topic.
    const { error } = await host.client.from("blocks").insert({ blocker_id: host.id, blocked_id: guest.id });
    expect(error).toBeNull();
    expect(await canJoin(guest.id, `conversation:${chat!.id}`)).toBe(false);
    expect(await canJoin(host.id, `conversation:${chat!.id}`)).toBe(true);
  });

  it("nobody may send: there is no insert policy on realtime.messages", async () => {
    const rows = await sql<{ cmd: string }>(
      `select cmd from pg_policies where schemaname = 'realtime' and tablename = 'messages'`,
    );
    expect(rows.map((r) => r.cmd)).toEqual(["SELECT"]);
  });

  it("the triggers are in place and the chat payload carries only ids", async () => {
    const rows = await sql<{ tgname: string }>(
      `select tgname from pg_trigger where tgrelid in ('public.notifications'::regclass, 'public.messages'::regclass)
         and tgname in ('broadcast_notification', 'broadcast_message') order by 1`,
    );
    expect(rows.map((r) => r.tgname)).toEqual(["broadcast_message", "broadcast_notification"]);
    const sent = await sql<{ payload: Record<string, unknown>; topic: string }>(
      `select payload, topic from realtime.messages where topic = 'conversation:${w.chatId}' and event = 'message' order by inserted_at desc limit 1`,
    );
    expect(sent).toHaveLength(1); // the world's "Door code is 4821"
    expect(Object.keys(sent[0].payload).sort()).toEqual(["conversation_id", "id"]);
  });
});

/** Joins a private topic as this person; resolves with the final status. */
async function join(
  client: SupabaseClient,
  topic: string,
  onMessage?: (payload: Record<string, unknown>) => void,
): Promise<{ status: string; channel: RealtimeChannel }> {
  const { data } = await client.auth.getSession();
  await client.realtime.setAuth(data.session?.access_token ?? null);
  return new Promise((resolve) => {
    const channel = client.channel(topic, { config: { private: true } });
    if (onMessage) channel.on("broadcast", { event: "*" }, (m) => onMessage(m.payload as Record<string, unknown>));
    const timer = setTimeout(() => resolve({ status: "NO_ANSWER", channel }), 12_000);
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        clearTimeout(timer);
        resolve({ status, channel });
      }
    });
  });
}

describe("through the Realtime server", () => {
  it("a stranger is refused the party chat and someone else's bell; a participant gets the message", async () => {
    const stranger = await join(w.stranger.client, `conversation:${w.chatId}`);
    expect(stranger.status).toBe("CHANNEL_ERROR");
    const nosy = await join(w.stranger.client, `user:${w.host.id}`);
    expect(nosy.status).toBe("CHANNEL_ERROR");

    const received: Record<string, unknown>[] = [];
    const guest = await join(w.going.client, `conversation:${w.chatId}`, (p) => received.push(p));
    expect(guest.status).toBe("SUBSCRIBED");

    const { data: msg } = await w.host.client
      .from("messages")
      .insert({ conversation_id: w.chatId, sender_id: w.host.id, content: "Bring snacks" })
      .select("id")
      .single();
    await expect.poll(() => received.length, { timeout: 10_000 }).toBeGreaterThan(0);
    expect(received[0]).toEqual({ id: msg!.id, conversation_id: w.chatId });

    await w.stranger.client.removeAllChannels();
    await w.going.client.removeAllChannels();
  });

  it("a person's bell hears their own new notification and nothing else", async () => {
    const star = await createTestUser("star");
    const fan = await createTestUser("fan");
    const received: Record<string, unknown>[] = [];
    const own = await join(star.client, `user:${star.id}`, (p) => received.push(p));
    expect(own.status).toBe("SUBSCRIBED");

    // A notification for someone else first: must not arrive.
    await fan.client.from("follows").insert({ follower_id: fan.id, following_id: w.stranger.id });
    // Then one for star.
    await fan.client.from("follows").insert({ follower_id: fan.id, following_id: star.id });
    await expect.poll(() => received.length, { timeout: 10_000 }).toBe(1);
    const { data: note } = await star.client.from("notifications").select("id, type").single();
    expect(received[0]).toEqual({ id: note!.id, type: "new_follow" });
    expect(Object.keys(received[0]).sort()).toEqual(["id", "type"]); // no body, no actor
    await star.client.removeAllChannels();
  });
});
