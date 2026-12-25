/**
 * Every function the API exposes, called by people who shouldn't get
 * anything from it. (Which functions are exposed at all is pinned in
 * catalog.test.ts.)
 */
import { beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestParty, createTestUser } from "../support/supabase";
import { buildWorld, sql, type World } from "../support/world";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
});

describe("internal functions", () => {
  it("can't be called by a logged-out visitor or a signed-in user", async () => {
    const calls: [string, Record<string, unknown>][] = [
      ["create_notification", { p_user: w.host.id, p_actor: null, p_type: "new_follow", p_event: null, p_body: "Click this", p_link: "https://evil.example" }],
      ["create_next_parties", {}],
      ["refresh_demo_parties", {}],
      ["send_after_party_nudges", {}],
      ["after_party_nudge_at", { p_start: new Date().toISOString(), p_end: null, p_tz: "America/Detroit" }],
      ["next_party_start", { p_start: new Date().toISOString(), p_tz: "America/Detroit", p_frequency: "weekly" }],
      ["area_from_address", { p_address: "1 Main St, Ferndale, MI" }],
      ["random_pin_offset", {}],
      ["handle_new_user", {}],
      ["dispatch_notification_email", {}],
    ];
    for (const [fn, args] of calls) {
      for (const [who, client] of [["logged-out visitor", anonClient()], ["signed-in user", w.stranger.client]] as const) {
        const { error } = await client.rpc(fn, args);
        expect(error, `${who} calling ${fn}`).not.toBeNull();
      }
    }
    const { data } = await adminClient().from("notifications").select("id").eq("body", "Click this");
    expect(data).toEqual([]);
  });

  it("the scheduled jobs still run for the system", async () => {
    for (const fn of ["send_after_party_nudges", "refresh_demo_parties"]) {
      expect((await adminClient().rpc(fn)).error, fn).toBeNull();
    }
  });
});

describe("host-only functions", () => {
  it("set_attendance: only the host, only for confirmed guests", async () => {
    for (const user of [w.going, w.stranger, w.blocked]) {
      const { error } = await user.client.rpc("set_attendance", { p_attendee_id: w.rows.going, p_present: true });
      expect(error, user.username).not.toBeNull();
    }
    expect((await anonClient().rpc("set_attendance", { p_attendee_id: w.rows.going, p_present: true })).error).not.toBeNull();
    const notGoing = await w.host.client.rpc("set_attendance", { p_attendee_id: w.rows.requested, p_present: true });
    expect(notGoing.error).not.toBeNull();
  });

  it("set_party_repeat and respond_to_request: only the host", async () => {
    for (const client of [w.going.client, w.stranger.client, anonClient()]) {
      expect((await client.rpc("set_party_repeat", { p_event_id: w.party.id, p_frequency: "weekly" })).error).not.toBeNull();
      expect((await client.rpc("respond_to_request", { p_attendee_id: w.rows.requested, p_approve: true })).error).not.toBeNull();
    }
  });

  it("host_party_views: your own parties only, and not when logged out", async () => {
    const visitor = "visitor-" + crypto.randomUUID();
    await anonClient().rpc("record_party_view", { p_event_id: w.party.id, p_visitor_id: visitor });
    const mine = await w.host.client.rpc("host_party_views");
    expect(mine.error).toBeNull();
    expect((mine.data as { event_id: string; viewers: number }[]).find((r) => r.event_id === w.party.id)?.viewers).toBe(1);
    const theirs = await w.stranger.client.rpc("host_party_views");
    expect((theirs.data as { event_id: string }[]).some((r) => r.event_id === w.party.id)).toBe(false);
    expect((await anonClient().rpc("host_party_views")).error).not.toBeNull();
  });
});

describe("functions anyone may call", () => {
  it("record_party_view counts a visitor once, and never the host or a hidden party", async () => {
    const host = await createTestUser("host");
    const party = await createTestParty(host);
    const draft = await createTestParty(host, { status: "draft" });
    const v = "visitor-" + crypto.randomUUID();
    const count = async (id: string) => Number((await sql<{ n: string }>(`select count(*) n from public.party_views where event_id = '${id}'`))[0].n);
    await anonClient().rpc("record_party_view", { p_event_id: party.id, p_visitor_id: v });
    await anonClient().rpc("record_party_view", { p_event_id: party.id, p_visitor_id: v });
    await host.client.rpc("record_party_view", { p_event_id: party.id, p_visitor_id: "host-device-1" });
    await anonClient().rpc("record_party_view", { p_event_id: party.id, p_visitor_id: "x" }); // too short to be a real id
    await anonClient().rpc("record_party_view", { p_event_id: draft.id, p_visitor_id: v });
    expect(await count(party.id)).toBe(1);
    expect(await count(draft.id)).toBe(0);
  });

  it("unsubscribe_by_token works only with the real token", async () => {
    const user = await createTestUser("subscriber");
    const wrong = await anonClient().rpc("unsubscribe_by_token", { p_token: crypto.randomUUID() });
    expect(wrong.data).toBe(false);
    const { data: before } = await user.client.from("profile_private").select("email_opt_in, unsubscribe_token").single();
    expect(before!.email_opt_in).toBe(true);
    const right = await anonClient().rpc("unsubscribe_by_token", { p_token: before!.unsubscribe_token });
    expect(right.data).toBe(true);
    expect((await user.client.from("profile_private").select("email_opt_in").single()).data!.email_opt_in).toBe(false);
  });

  it("blocked_user_ids answers only about the caller", async () => {
    expect((await w.host.client.rpc("blocked_user_ids")).data).toEqual([w.blocked.id]);
    expect((await w.blocked.client.rpc("blocked_user_ids")).data).toEqual([w.host.id]);
    expect((await w.stranger.client.rpc("blocked_user_ids")).data).toEqual([]);
    // Logged out it's callable (the guest-list policy runs as the visitor,
    // migration 00050) but there is no caller to answer about.
    const anon = await anonClient().rpc("blocked_user_ids");
    expect(anon.error).toBeNull();
    expect(anon.data).toEqual([]);
  });

  it("is_conversation_participant answers only about the caller", async () => {
    expect((await w.going.client.rpc("is_conversation_participant", { conv_id: w.chatId })).data).toBe(true);
    expect((await w.stranger.client.rpc("is_conversation_participant", { conv_id: w.chatId })).data).toBe(false);
    expect((await anonClient().rpc("is_conversation_participant", { conv_id: w.chatId })).data).toBe(false);
  });
});

describe("cancelling a party", () => {
  it("tells everyone with a place, once, and only for an upcoming party", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const upcoming = await createTestParty(host);
    const ended = await createTestParty(host);
    for (const p of [upcoming, ended]) {
      await adminClient().from("event_attendees").insert({ event_id: p.id, user_id: guest.id, status: "going" });
    }
    await adminClient().from("events").update({ start_time: new Date(Date.now() - 5 * 3600_000).toISOString(), end_time: new Date(Date.now() - 2 * 3600_000).toISOString() }).eq("id", ended.id);
    const told = async () => (await guest.client.from("notifications").select("event_id").eq("type", "party_cancelled")).data!.map((n) => n.event_id);

    await host.client.from("events").update({ status: "cancelled" }).eq("id", ended.id);
    expect(await told()).toEqual([]);
    await host.client.from("events").update({ status: "cancelled" }).eq("id", upcoming.id);
    expect(await told()).toEqual([upcoming.id]);
    // Saving it again as cancelled doesn't repeat the message.
    await host.client.from("events").update({ status: "cancelled", title: "still cancelled" }).eq("id", upcoming.id);
    expect(await told()).toEqual([upcoming.id]);
  });
});
