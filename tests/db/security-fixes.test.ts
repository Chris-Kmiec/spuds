/**
 * The December security review (migration 00048): stable public pins, no
 * street in "City, ST", pictures only from Spuds, no listing the picture
 * buckets, blocks that work during and after a party, and private check-ins.
 */
import { describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestParty, createTestUser, inHours, inMinutes, liveParty, PNG, rsvp, type TestUser } from "../support/supabase";
import { sql, statusOf } from "../support/world";

const metresBetween = (a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) =>
  Math.hypot(
    (a.latitude - b.latitude) * 111_320,
    (a.longitude - b.longitude) * 111_320 * Math.cos((b.latitude * Math.PI) / 180),
  );

describe("area_from_address", () => {
  const cases: [string, string | null][] = [
    ["Joe's place, 123 Main St, Detroit MI 48201", "Detroit, MI"],
    ["5201 Woodward Avenue, Detroit, MI", "Detroit, MI"],
    ["123 Main St, Detroit, MI 48201", "Detroit, MI"],
    ["123 Main St, Detroit, MI 48201, USA", "Detroit, MI"],
    ["123 Main St, Detroit, MI 48201, United States", "Detroit, MI"],
    ["Detroit, Michigan", "Detroit, MI"],
    ["Detroit, MI", "Detroit, MI"],
    ["123 Main St", null],
    ["123 Main St, 48201", null],
    ["Corktown, Detroit", null],
    ["10 Downing St, London, UK", null],
    ["", null],
  ];
  for (const [input, expected] of cases) {
    it(`${JSON.stringify(input)} → ${JSON.stringify(expected)}`, async () => {
      const [row] = await sql<{ area: string | null }>(
        `select public.area_from_address('${input.replace(/'/g, "''")}') as area`,
      );
      expect(row.area).toBe(expected);
    });
  }

  it("a party's public area never carries the street", async () => {
    const host = await createTestUser("host");
    const p = await createTestParty(host, { address: "Joe's place, 123 Main St, Detroit MI 48201" });
    const { data } = await anonClient().from("events").select("area").eq("id", p.id).single();
    expect(data!.area).toBe("Detroit, MI");
  });
});

describe("public map pins", () => {
  it("are identical for every party at the same address by the same host, and never on the real spot", async () => {
    const host = await createTestUser("host");
    const spot = { address: "44 Same Pl, Ferndale, MI", latitude: 42.4606, longitude: -83.1346 };
    const a = await createTestParty(host, spot);
    const b = await createTestParty(host, spot);
    const { data } = await anonClient().from("events").select("id, latitude, longitude").in("id", [a.id, b.id]);
    expect(data).toHaveLength(2);
    expect(data![0].latitude).toBe(data![1].latitude);
    expect(data![0].longitude).toBe(data![1].longitude);
    const metres = metresBetween(data![0], spot);
    expect(metres).toBeGreaterThanOrEqual(150);
    expect(metres).toBeLessThanOrEqual(510);
  });

  it("a repeat gets the same pin as the party before it", async () => {
    const host = await createTestUser("host");
    const p = await createTestParty(host, { latitude: 42.3314, longitude: -83.0458 });
    expect((await host.client.rpc("set_party_repeat", { p_event_id: p.id, p_frequency: "weekly" })).error).toBeNull();
    await adminClient().from("events").update({ start_time: inMinutes(-3 * 1440), end_time: inMinutes(-3 * 1440 + 60) }).eq("id", p.id);
    await sql(`select create_next_parties()`);
    const rows = await sql<{ latitude: number; longitude: number }>(
      `select latitude, longitude from events where series_id = (select series_id from events where id = '${p.id}')`,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual(rows[1]);
  });

  it("moving the party moves the pin; moving it back restores the same pin", async () => {
    const host = await createTestUser("host");
    const p = await createTestParty(host, { latitude: 41.9, longitude: -87.65 });
    const pin = async () => (await anonClient().from("events").select("latitude, longitude").eq("id", p.id).single()).data!;
    const first = await pin();
    await host.client.from("events").update({ latitude: 41.95, longitude: -87.7 }).eq("id", p.id);
    const moved = await pin();
    expect(moved).not.toEqual(first);
    await host.client.from("events").update({ latitude: 41.9, longitude: -87.65 }).eq("id", p.id);
    expect(await pin()).toEqual(first);
  });
});

describe("picture addresses", () => {
  it("a tracking pixel on another server is refused, a Spuds upload is accepted", async () => {
    const user = await createTestUser("pics");
    const evil = "https://evil.example/p.gif";
    const storage = `http://127.0.0.1:44321/storage/v1/object/public/avatars/${user.id}/a.png`;
    const hosted = `https://abcdefghijklmnop.supabase.co/storage/v1/object/public/event-images/${user.id}/c.jpg`;

    expect((await user.client.from("profiles").update({ avatar_url: evil }).eq("id", user.id)).error).not.toBeNull();
    expect((await user.client.from("profiles").update({ avatar_url: storage }).eq("id", user.id)).error).toBeNull();
    expect((await user.client.from("profiles").update({ avatar_url: hosted }).eq("id", user.id)).error).toBeNull();
    // Look-alike hosts don't pass.
    const lookalike = "https://abc.supabase.co.evil.example/storage/v1/object/public/avatars/x.png";
    expect((await user.client.from("profiles").update({ avatar_url: lookalike }).eq("id", user.id)).error).not.toBeNull();

    const party = await createTestParty(user);
    expect((await user.client.from("events").update({ image_url: evil }).eq("id", party.id)).error).not.toBeNull();
    expect((await user.client.from("events").update({ image_url: hosted }).eq("id", party.id)).error).toBeNull();
    await expect(createTestParty(user, { image_url: evil } as never)).rejects.toThrow();

    const clan = await user.client
      .from("communities")
      .insert({ creator_id: user.id, name: `Pics ${user.id.slice(0, 6)}`, slug: `pics-${user.id.slice(0, 8)}`, image_url: evil })
      .select();
    expect(clan.error).not.toBeNull();
  });

  it("a signup with a made-up avatar still works, without the avatar", async () => {
    const { data, error } = await adminClient().auth.admin.createUser({
      email: `t_avatar_${Date.now()}@test.getspuds.com`,
      password: "spuds-test-pass-123",
      email_confirm: true,
      user_metadata: { username: `t_avatar_${Date.now()}`, avatar_url: "https://evil.example/p.gif" },
    });
    expect(error).toBeNull();
    const { data: profile } = await adminClient().from("profiles").select("avatar_url").eq("id", data.user!.id).single();
    expect(profile!.avatar_url).toBeNull();
  });
});

describe("the picture buckets", () => {
  it("can't be listed by a logged-out visitor or by someone else", async () => {
    const owner = await createTestUser("owner");
    expect((await owner.client.storage.from("avatars").upload(`${owner.id}/me.png`, PNG, { contentType: "image/png" })).error).toBeNull();

    for (const bucket of ["avatars", "event-images", "community-images"]) {
      const anon = await anonClient().storage.from(bucket).list(owner.id);
      expect(anon.data ?? [], bucket).toEqual([]);
      const root = await anonClient().storage.from(bucket).list();
      expect(root.data ?? [], bucket).toEqual([]);
    }
    const other = await createTestUser("other");
    expect((await other.client.storage.from("avatars").list(owner.id)).data ?? []).toEqual([]);
    // The owner still sees their own, and the file still loads by URL.
    expect((await owner.client.storage.from("avatars").list(owner.id)).data!.map((f) => f.name)).toContain("me.png");
    const url = anonClient().storage.from("avatars").getPublicUrl(`${owner.id}/me.png`).data.publicUrl;
    expect((await fetch(url)).status).toBe(200);
    // Replacing your own file works.
    expect((await owner.client.storage.from("avatars").upload(`${owner.id}/me.png`, PNG, { contentType: "image/png", upsert: true })).error).toBeNull();
  });
});

describe("blocking during and after a party", () => {
  it("blocking a guest mid-party cancels their spot, the address and the chat seat", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await liveParty(host);
    await rsvp(guest, party.id);
    expect((await guest.client.from("event_locations").select("address").eq("event_id", party.id)).data).toHaveLength(1);

    expect((await host.client.from("blocks").insert({ blocker_id: host.id, blocked_id: guest.id })).error).toBeNull();

    expect(await statusOf(guest.id, party.id)).toBe("cancelled");
    expect((await guest.client.from("event_locations").select("address").eq("event_id", party.id)).data ?? []).toEqual([]);
    const seats = await sql<{ n: string }>(
      `select count(*) as n from conversation_participants p join conversations c on c.id = p.conversation_id
        where c.event_id = '${party.id}' and p.user_id = '${guest.id}'`,
    );
    expect(Number(seats[0].n)).toBe(0);
    const tap = await guest.client.rpc("check_in_myself", { p_event: party.id });
    expect(tap.error).not.toBeNull();
  });

  it("parties already over are left as they were", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    await adminClient().from("event_attendees").insert({ event_id: party.id, user_id: guest.id, status: "going" });
    await adminClient().from("events").update({ start_time: inMinutes(-600), end_time: inMinutes(-300) }).eq("id", party.id);
    await host.client.from("blocks").insert({ blocker_id: host.id, blocked_id: guest.id });
    expect(await statusOf(guest.id, party.id)).toBe("going");
  });

  it("a blocked person can't see an invite-only party, even after opening the invite", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host, { visibility: "invite" });
    const code = (await host.client.from("event_invites").select("code").eq("event_id", party.id).single()).data!.code;
    expect((await guest.client.rpc("redeem_party_invite", { p_event: party.id, p_code: code })).data).toBe(true);
    expect((await guest.client.from("events").select("id").eq("id", party.id)).data).toHaveLength(1);

    await host.client.from("blocks").insert({ blocker_id: host.id, blocked_id: guest.id });

    expect((await guest.client.from("events").select("id").eq("id", party.id)).data ?? []).toEqual([]);
    expect((await guest.client.rpc("can_see_party", { p_event: party.id })).data).toBe(false);
    const access = await sql<{ n: string }>(
      `select count(*) as n from event_invite_access where event_id = '${party.id}' and user_id = '${guest.id}'`,
    );
    expect(Number(access[0].n)).toBe(0);
  });

  it("a guest who blocks the host loses their invitation too", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host, { visibility: "invite" });
    const code = (await host.client.from("event_invites").select("code").eq("event_id", party.id).single()).data!.code;
    await guest.client.rpc("redeem_party_invite", { p_event: party.id, p_code: code });
    await guest.client.from("blocks").insert({ blocker_id: guest.id, blocked_id: host.id });
    expect((await guest.client.from("events").select("id").eq("id", party.id)).data ?? []).toEqual([]);
  });

  it("a cancelled or declined RSVP alone doesn't open an invite-only party", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host, { visibility: "invite" });
    await adminClient().from("event_attendees").insert({ event_id: party.id, user_id: guest.id, status: "declined" });
    expect((await guest.client.rpc("can_see_party", { p_event: party.id })).data).toBe(false);
    await adminClient().from("event_attendees").update({ status: "going" }).eq("event_id", party.id).eq("user_id", guest.id);
    expect((await guest.client.rpc("can_see_party", { p_event: party.id })).data).toBe(true);
  });

  it("no review across a block", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    await adminClient().from("event_attendees").insert({ event_id: party.id, user_id: guest.id, status: "going" });
    await adminClient().from("events").update({ start_time: inMinutes(-300), end_time: inMinutes(-120) }).eq("id", party.id);
    await guest.client.from("blocks").insert({ blocker_id: guest.id, blocked_id: host.id });
    const { error } = await guest.client
      .from("reviews")
      .insert({ reviewer_id: guest.id, reviewed_user_id: host.id, event_id: party.id, rating: 1 });
    expect(error).not.toBeNull();
  });

  it("a repeating party doesn't re-invite or notify a blocked guest", async () => {
    const host = await createTestUser("host");
    const kept = await createTestUser("kept");
    const blocked = await createTestUser("blocked");
    const party = await createTestParty(host, { visibility: "invite" });
    for (const g of [kept, blocked]) {
      await adminClient().from("event_attendees").insert({ event_id: party.id, user_id: g.id, status: "going" });
    }
    expect((await host.client.rpc("set_party_repeat", { p_event_id: party.id, p_frequency: "weekly" })).error).toBeNull();
    await adminClient().from("events").update({ start_time: inMinutes(-3 * 1440), end_time: inMinutes(-3 * 1440 + 60) }).eq("id", party.id);
    // Over, so the block leaves the old RSVP alone.
    await host.client.from("blocks").insert({ blocker_id: host.id, blocked_id: blocked.id });
    await sql(`select create_next_parties()`);

    const [next] = await sql<{ id: string }>(
      `select id from events where series_id = (select series_id from events where id = '${party.id}') and id <> '${party.id}'`,
    );
    expect(next).toBeDefined();
    const invited = await sql<{ user_id: string }>(`select user_id from event_invite_access where event_id = '${next.id}'`);
    expect(invited.map((r) => r.user_id)).toEqual([kept.id]);
    const told = await sql<{ user_id: string }>(
      `select user_id from notifications where event_id = '${next.id}' and type = 'party_repeat'`,
    );
    expect(told.map((r) => r.user_id)).toEqual([kept.id]);
  });
});

describe("who is at a party right now", () => {
  async function liveWithCheckIn() {
    const host = await createTestUser("host");
    const here = await createTestUser("here");
    const waiting = await createTestUser("waiting");
    const stranger = await createTestUser("stranger");
    const party = await liveParty(host, { capacity: 1 });
    await rsvp(here, party.id);
    await rsvp(waiting, party.id); // full: waitlist
    expect((await here.client.rpc("check_in_myself", { p_event: party.id })).error).toBeNull();
    return { host, here, waiting, stranger, party };
  }

  it("nobody can read checked_in_at or checked_in_by from the guest list", async () => {
    const { host, here, stranger, party } = await liveWithCheckIn();
    for (const [who, client] of [["logged-out visitor", anonClient()], ["stranger", stranger.client], ["guest", here.client], ["host", host.client]] as const) {
      for (const columns of ["checked_in_at", "checked_in_by", "*"]) {
        const { data, error } = await client.from("event_attendees").select(columns).eq("event_id", party.id);
        expect(error, `${who} reading ${columns}`).not.toBeNull();
        expect(data, who).toBeNull();
      }
      // Filtering on it would leak it too.
      const filtered = await client.from("event_attendees").select("user_id").eq("event_id", party.id).not("checked_in_at", "is", null);
      expect(filtered.error, who).not.toBeNull();
    }
  });

  it("the host and going guests get it from party_presence(); nobody else does", async () => {
    const { host, here, waiting, stranger, party } = await liveWithCheckIn();
    for (const [who, user] of [["host", host], ["going guest", here]] as const) {
      const { data, error } = await user.client.rpc("party_presence", { p_events: [party.id] });
      expect(error, who).toBeNull();
      expect(data, who).toHaveLength(1);
      expect(data![0].user_id, who).toBe(here.id);
      expect(data![0].checked_in_by, who).toBe("self");
    }
    for (const [who, user] of [["waitlisted guest", waiting], ["stranger", stranger]] as const) {
      const { data } = await user.client.rpc("party_presence", { p_events: [party.id] });
      expect(data ?? [], who).toEqual([]);
    }
    const anon = await anonClient().rpc("party_presence", { p_events: [party.id] });
    expect(anon.data ?? []).toEqual([]);
  });

  it("'showed up to N parties' only counts parties that are over", async () => {
    const { here, party } = await liveWithCheckIn();
    const count = async () =>
      ((await anonClient().rpc("showed_up_counts", { p_users: [here.id] })).data ?? [])[0]?.parties ?? 0;
    expect(await count()).toBe(0);
    await adminClient().from("events").update({ start_time: inMinutes(-300), end_time: inMinutes(-120) }).eq("id", party.id);
    expect(await count()).toBe(1);
  });

  it("'showed up to N parties' only counts the last 12 months", async () => {
    const { here, party } = await liveWithCheckIn();
    // Ends this many days ago; with no end time, a party lasts four hours.
    const endedDaysAgo = async (days: number, { openEnded = false } = {}) => {
      const { error } = await adminClient()
        .from("events")
        .update({
          start_time: inHours(-24 * days - 4),
          end_time: openEnded ? null : inHours(-24 * days),
        })
        .eq("id", party.id);
      expect(error).toBeNull();
      const { data } = await anonClient().rpc("showed_up_counts", { p_users: [here.id] });
      return data?.[0]?.parties ?? 0;
    };
    // Two days either side of a year, so a leap year can't tip it.
    expect(await endedDaysAgo(363)).toBe(1);
    expect(await endedDaysAgo(368)).toBe(0);
    expect(await endedDaysAgo(363, { openEnded: true })).toBe(1);
    expect(await endedDaysAgo(368, { openEnded: true })).toBe(0);
  });
});
