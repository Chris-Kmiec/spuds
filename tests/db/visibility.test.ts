/**
 * Who can SEE what. One approval party with a person in every position
 * (see tests/support/world.ts), and each private thing checked from each
 * position, through the same public API the browser uses.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestParty, createTestUser, rsvp, type TestUser } from "../support/supabase";
import { buildWorld, everyone, PRIVATE_ADDRESS, type World } from "../support/world";
import type { SupabaseClient } from "@supabase/supabase-js";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
});

/** Logged-out visitor plus everyone signed in. */
function allViewers(): [string, SupabaseClient][] {
  return [["logged-out visitor", anonClient()], ...everyone(w).map(([l, u]) => [l, u.client] as [string, SupabaseClient])];
}

describe("the exact address (event_locations)", () => {
  it("is visible to the host and to guests who are going, and to nobody else", async () => {
    const canSee = new Set(["host", "going guest"]);
    for (const [who, client] of allViewers()) {
      const { data } = await client.from("event_locations").select("address, latitude, longitude").eq("event_id", w.party.id);
      if (canSee.has(who)) {
        expect(data, who).toHaveLength(1);
        expect(data![0].address, who).toBe(PRIVATE_ADDRESS);
      } else {
        expect(data ?? [], `${who} must not see the address`).toEqual([]);
      }
    }
  });

  it("isn't anywhere on the public party row, and the public pin is moved off the real spot", async () => {
    const { data: priv } = await w.host.client.from("event_locations").select("latitude, longitude").eq("event_id", w.party.id).single();
    for (const [who, client] of allViewers()) {
      const { data } = await client.from("events").select("*").eq("id", w.party.id).single();
      expect(data, who).not.toBeNull();
      expect(JSON.stringify(data), who).not.toContain("Hidden Ln");
      expect(data!.address, who).toBeNull();
      expect(data!.area, who).toBe("Ferndale, MI");
      // 150–400 m away: never the door itself.
      const metres = Math.hypot((data!.latitude - priv!.latitude) * 111_320, (data!.longitude - priv!.longitude) * 111_320 * Math.cos((priv!.latitude * Math.PI) / 180));
      expect(metres, who).toBeGreaterThan(100);
      expect(metres, who).toBeLessThan(600);
    }
  });

  it("can't be written by anyone, the host included, except through the party itself", async () => {
    for (const [who, user] of everyone(w)) {
      const upd = await user.client.from("event_locations").update({ address: "1 Hacked St" }).eq("event_id", w.party.id).select();
      expect(upd.data ?? [], who).toEqual([]);
      const del = await user.client.from("event_locations").delete().eq("event_id", w.party.id).select();
      expect(del.data ?? [], who).toEqual([]);
    }
    const { data } = await w.host.client.from("event_locations").select("address").eq("event_id", w.party.id).single();
    expect(data!.address).toBe(PRIVATE_ADDRESS);
  });

  it("goes away again when a going guest cancels", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host, { address: PRIVATE_ADDRESS });
    await guest.client.from("event_attendees").insert({ event_id: party.id, user_id: guest.id, status: "going" });
    const look = () => guest.client.from("event_locations").select("address").eq("event_id", party.id);
    expect((await look()).data).toHaveLength(1);
    await guest.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", guest.id);
    expect((await look()).data).toEqual([]);
  });
});

describe("the guest list (event_attendees)", () => {
  it("shows requests and declines only to that guest and the host", async () => {
    for (const [who, client] of allViewers()) {
      const { data } = await client.from("event_attendees").select("user_id, status, message").eq("event_id", w.party.id);
      const seen = new Map((data ?? []).map((r) => [r.user_id, r.status]));
      // Someone the host blocked sees nobody (migration 00048).
      if (who === "blocked user") {
        expect([...seen.keys()], who).toEqual([]);
        continue;
      }
      // Everyone else sees who is going and who is waiting.
      expect(seen.get(w.going.id), who).toBe("going");
      expect(seen.get(w.waitlisted.id), who).toBe("waitlist");
      const seesRequested = who === "host" || who === "requested guest";
      const seesDeclined = who === "host" || who === "declined guest";
      expect(seen.has(w.requested.id), `${who} seeing the pending request`).toBe(seesRequested);
      expect(seen.has(w.declined.id), `${who} seeing the decline`).toBe(seesDeclined);
    }
  });
});

/**
 * Migration 00050 answers the common case (a published public party, no
 * block with the host) without calling can_see_party(). These make sure
 * everything else still takes the long way round and comes out the same.
 */
describe("the guest list, off the fast path", () => {
  it("is hidden both ways across a block, even on a public party", async () => {
    // The world already has someone the host blocked (above). This is the
    // other direction: a viewer who blocked the host.
    const blocker = await createTestUser("blocker");
    const before = await blocker.client.from("event_attendees").select("user_id").eq("event_id", w.party.id);
    expect(before.data!.map((r) => r.user_id)).toContain(w.going.id);
    await blocker.client.from("blocks").insert({ blocker_id: blocker.id, blocked_id: w.host.id });
    const after = await blocker.client.from("event_attendees").select("user_id").eq("event_id", w.party.id);
    expect(after.data ?? []).toEqual([]);
    // Their own RSVPs elsewhere are untouched.
    const other = await createTestParty(await createTestUser("other"));
    await rsvp(blocker, other.id);
    const mine = await blocker.client.from("event_attendees").select("event_id").eq("user_id", blocker.id);
    expect(mine.data!.map((r) => r.event_id)).toEqual([other.id]);
  });

  it("of an invite-only party is shown to the host, the guests and the invited, and to nobody else", async () => {
    const host = await createTestUser("host");
    const going = await createTestUser("going");
    const invited = await createTestUser("invited");
    const blocked = await createTestUser("blocked");
    const party = await createTestParty(host, { visibility: "invite" });
    const { data: invite } = await adminClient().from("event_invites").select("code").eq("event_id", party.id).single();
    for (const u of [going, invited, blocked]) {
      const { data: ok } = await u.client.rpc("redeem_party_invite", { p_event: party.id, p_code: invite!.code });
      expect(ok).toBe(true);
    }
    await rsvp(going, party.id);
    await host.client.from("blocks").insert({ blocker_id: host.id, blocked_id: blocked.id });

    const sees: [string, SupabaseClient, boolean][] = [
      ["host", host.client, true],
      ["going guest", going.client, true],
      ["invited", invited.client, true],
      ["blocked (was invited)", blocked.client, false],
      ["stranger", w.stranger.client, false],
      ["logged-out visitor", anonClient(), false],
    ];
    for (const [who, client, can] of sees) {
      const { data } = await client.from("event_attendees").select("user_id").eq("event_id", party.id);
      expect((data ?? []).map((r) => r.user_id), who).toEqual(can ? [going.id] : []);
    }
  });

  it("of a draft or a cancelled party still shows the host and the guest their rows", async () => {
    for (const status of ["draft", "cancelled"] as const) {
      const party = await createTestParty(w.host, { status });
      // Rows are put there by the system so the RSVP rules don't get in the way.
      await adminClient().from("event_attendees").insert({ event_id: party.id, user_id: w.stranger.id, status: "going" });
      await adminClient().from("event_attendees").insert({ event_id: party.id, user_id: w.requested.id, status: "requested" });
      const asHost = await w.host.client.from("event_attendees").select("user_id, status").eq("event_id", party.id);
      expect(new Map(asHost.data!.map((r) => [r.user_id, r.status])), `host, ${status}`).toEqual(
        new Map([
          [w.stranger.id, "going"],
          [w.requested.id, "requested"],
        ]),
      );
      const asGuest = await w.stranger.client.from("event_attendees").select("user_id").eq("event_id", party.id);
      expect(asGuest.data!.map((r) => r.user_id), `guest, ${status}`).toContain(w.stranger.id);
      const asRequester = await w.requested.client.from("event_attendees").select("user_id").eq("event_id", party.id);
      expect(asRequester.data!.map((r) => r.user_id), `requester, ${status}`).toContain(w.requested.id);
      // Nobody sees the pending request but the host and the person asking.
      expect(asGuest.data!.map((r) => r.user_id), `guest, ${status}`).not.toContain(w.requested.id);
      const asAnon = await anonClient().from("event_attendees").select("user_id").eq("event_id", party.id);
      expect((asAnon.data ?? []).map((r) => r.user_id), `visitor, ${status}`).not.toContain(w.requested.id);
    }
  });

  it("gives a logged-out visitor exactly the going, waiting and cancelled rows of a public party", async () => {
    const { data } = await anonClient().from("event_attendees").select("user_id, status").eq("event_id", w.party.id);
    expect(new Map(data!.map((r) => [r.user_id, r.status]))).toEqual(
      new Map([
        [w.going.id, "going"],
        [w.waitlisted.id, "waitlist"],
      ]),
    );
  });
});

describe("the party chat", () => {
  it("can be read by the host and going guests only", async () => {
    const canRead = new Set(["host", "going guest"]);
    for (const [who, client] of allViewers()) {
      const messages = await client.from("messages").select("content").eq("conversation_id", w.chatId);
      const conv = await client.from("conversations").select("id").eq("id", w.chatId);
      const people = await client.from("conversation_participants").select("user_id").eq("conversation_id", w.chatId);
      if (canRead.has(who)) {
        expect(messages.data, who).toEqual([{ content: "Door code is 4821" }]);
        expect(conv.data, who).toHaveLength(1);
      } else {
        expect(messages.data ?? [], `${who} must not read the chat`).toEqual([]);
        expect(conv.data ?? [], who).toEqual([]);
        expect(people.data ?? [], who).toEqual([]);
      }
    }
  });
});

describe("private profile fields (profile_private)", () => {
  it("are visible only to their owner", async () => {
    await w.host.client.from("profile_private").update({ latitude: 42.46, longitude: -83.13 }).eq("user_id", w.host.id);
    for (const [who, client] of allViewers()) {
      const { data } = await client.from("profile_private").select("user_id, latitude, unsubscribe_token");
      if (who === "logged-out visitor") {
        expect(data ?? [], who).toEqual([]);
      } else {
        // Exactly one row: their own.
        expect(data, who).toHaveLength(1);
        const me = everyone(w).find(([l]) => l === who)![1];
        expect(data![0].user_id, who).toBe(me.id);
      }
    }
  });

  it("aren't on the public profile", async () => {
    const { data } = await anonClient().from("profiles").select("*").eq("id", w.host.id).single();
    expect(Object.keys(data!).sort()).toEqual(
      ["avatar_url", "bio", "created_at", "display_name", "id", "location", "onboarded", "username"].sort(),
    );
  });

  it("can't be changed or taken over by someone else", async () => {
    const upd = await w.stranger.client.from("profile_private").update({ email_opt_in: false }).eq("user_id", w.host.id).select();
    expect(upd.data ?? []).toEqual([]);
    const ins = await w.stranger.client.from("profile_private").insert({ user_id: w.host.id });
    expect(ins.error).not.toBeNull();
    const mine = await w.stranger.client.from("profile_private").update({ user_id: w.host.id }).eq("user_id", w.stranger.id);
    expect(mine.error).not.toBeNull();
  });
});

describe("reports", () => {
  it("can be filed by anyone signed in and read back by no one", async () => {
    const filed = await w.going.client.from("reports").insert({ reporter_id: w.going.id, reported_user_id: w.host.id, event_id: w.party.id, reason: "unsafe" });
    expect(filed.error).toBeNull();
    for (const [who, client] of allViewers()) {
      const { data } = await client.from("reports").select("id");
      expect(data ?? [], `${who} must not read reports`).toEqual([]);
    }
  });

  it("can't be filed in someone else's name, pre-resolved, or by a logged-out visitor", async () => {
    const forged = await w.stranger.client.from("reports").insert({ reporter_id: w.going.id, reported_user_id: w.host.id, reason: "spam" });
    expect(forged.error).not.toBeNull();
    const resolved = await w.stranger.client.from("reports").insert({ reporter_id: w.stranger.id, reported_user_id: w.host.id, reason: "spam", status: "resolved" });
    expect(resolved.error).not.toBeNull();
    const anon = await anonClient().from("reports").insert({ reported_user_id: w.host.id, reason: "spam" });
    expect(anon.error).not.toBeNull();
  });

  it("are limited to ten a day per person", async () => {
    const user = await createTestUser("reporter");
    for (let i = 0; i < 10; i++) {
      const { error } = await user.client.from("reports").insert({ reporter_id: user.id, reported_user_id: w.host.id, reason: "spam" });
      expect(error, `report ${i + 1}`).toBeNull();
    }
    const { error } = await user.client.from("reports").insert({ reporter_id: user.id, reported_user_id: w.host.id, reason: "spam" });
    expect(error?.message).toContain("a lot of reports today");
  });
});

describe("notifications", () => {
  it("are visible only to the person they're for", async () => {
    // The host has some (join requests); nobody else can read them.
    const mine = await w.host.client.from("notifications").select("id, user_id");
    expect(mine.data!.length).toBeGreaterThan(0);
    expect(mine.data!.every((n) => n.user_id === w.host.id)).toBe(true);
    for (const [who, client] of allViewers()) {
      if (who === "host") continue;
      const { data } = await client.from("notifications").select("id").eq("user_id", w.host.id);
      expect(data ?? [], who).toEqual([]);
    }
  });

  it("can't be forged, redirected or deleted by users", async () => {
    const forged = await w.stranger.client.from("notifications").insert({ user_id: w.host.id, type: "new_follow", body: "Click here", link: "https://evil.example" });
    expect(forged.error).not.toBeNull();
    const self = await w.stranger.client.from("notifications").insert({ user_id: w.stranger.id, type: "new_follow", body: "x", link: "/" });
    expect(self.error).not.toBeNull();
    const edit = await w.stranger.client.from("notifications").update({ body: "edited" }).eq("user_id", w.host.id).select();
    expect(edit.data ?? []).toEqual([]);
    const del = await w.host.client.from("notifications").delete().eq("user_id", w.host.id).select();
    expect(del.data ?? []).toEqual([]);
  });
});

describe("blocks", () => {
  it("are visible only to the person who blocked", async () => {
    for (const [who, client] of allViewers()) {
      const { data } = await client.from("blocks").select("blocker_id, blocked_id");
      if (who === "host") expect(data).toEqual([{ blocker_id: w.host.id, blocked_id: w.blocked.id }]);
      else expect(data ?? [], `${who} must not see blocks`).toEqual([]);
    }
  });

  it("can't be created in someone else's name, or removed by the person blocked", async () => {
    const forged = await w.stranger.client.from("blocks").insert({ blocker_id: w.host.id, blocked_id: w.going.id });
    expect(forged.error).not.toBeNull();
    const undo = await w.blocked.client.from("blocks").delete().eq("blocked_id", w.blocked.id).select();
    expect(undo.data ?? []).toEqual([]);
    const still = await w.host.client.from("blocks").select("blocked_id");
    expect(still.data).toEqual([{ blocked_id: w.blocked.id }]);
  });
});

describe("parties that aren't public", () => {
  it("drafts and cancelled parties are visible only to their host", async () => {
    const draft = await createTestParty(w.host, { status: "draft" });
    const cancelled = await createTestParty(w.host, { status: "cancelled" });
    for (const [who, client] of allViewers()) {
      const { data } = await client.from("events").select("id").in("id", [draft.id, cancelled.id]);
      expect((data ?? []).length, who).toBe(who === "host" ? 2 : 0);
    }
  });
});

describe("tables only the system uses", () => {
  it("party views and reminders can't be read or written through the API", async () => {
    const users: [string, TestUser["client"]][] = [["logged-out visitor", anonClient()], ["host", w.host.client], ["stranger", w.stranger.client]];
    for (const [who, client] of users) {
      for (const table of ["party_views", "party_reminders"]) {
        const read = await client.from(table).select("*").limit(1);
        expect(read.data ?? [], `${who} reading ${table}`).toEqual([]);
        const write = await client.from(table).insert({ event_id: w.party.id, user_id: w.host.id, viewer_key: "u:forged-view" });
        expect(write.error, `${who} writing ${table}`).not.toBeNull();
      }
    }
  });
});
