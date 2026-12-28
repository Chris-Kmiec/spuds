/**
 * What an RSVP is allowed to do. The app always asks for "going" and the
 * database decides "going", "waitlist" or "requested"; these check it
 * reaches the right answer, including when someone skips the app and
 * calls the API directly.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { adminClient, createTestParty, createTestUser, rsvp } from "../support/supabase";
import { buildWorld, PRIVATE_ADDRESS, statusOf, type World } from "../support/world";

const HOUR = 60 * 60 * 1000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

async function goingCount(partyId: string) {
  const { count } = await adminClient().from("event_attendees").select("*", { count: "exact", head: true }).eq("event_id", partyId).eq("status", "going");
  return count ?? 0;
}

describe("capacity on an open party", () => {
  it("a direct 'going' on a full party lands on the waitlist", async () => {
    const host = await createTestUser("host");
    const first = await createTestUser("first");
    const late = await createTestUser("late");
    const party = await createTestParty(host, { capacity: 1 });
    await rsvp(first, party.id);
    const { data } = await rsvp(late, party.id, { status: "going" });
    expect(data?.status).toBe("waitlist");
    expect(await goingCount(party.id)).toBe(1);
  });

  it("someone on the waitlist can't promote themselves", async () => {
    const host = await createTestUser("host");
    const first = await createTestUser("first");
    const waiting = await createTestUser("waiting");
    const party = await createTestParty(host, { capacity: 1 });
    await rsvp(first, party.id);
    await rsvp(waiting, party.id, { status: "waitlist" });
    await waiting.client.from("event_attendees").update({ status: "going" }).eq("event_id", party.id).eq("user_id", waiting.id);
    expect(await statusOf(waiting.id, party.id)).toBe("waitlist");
    expect(await goingCount(party.id)).toBe(1);
  });

  it("someone who cancelled can't walk back into a party that has since filled", async () => {
    const host = await createTestUser("host");
    const flaky = await createTestUser("flaky");
    const other = await createTestUser("other");
    const party = await createTestParty(host, { capacity: 1 });
    await rsvp(flaky, party.id);
    await flaky.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", flaky.id);
    await rsvp(other, party.id);
    await flaky.client.from("event_attendees").update({ status: "going" }).eq("event_id", party.id).eq("user_id", flaky.id);
    expect(await statusOf(flaky.id, party.id)).toBe("waitlist");
    expect(await goingCount(party.id)).toBe(1);
  });

  it("the last spot goes to one person when two ask at the same moment", async () => {
    const host = await createTestUser("host");
    const party = await createTestParty(host, { capacity: 1 });
    const racers = await Promise.all(Array.from({ length: 5 }, (_, i) => createTestUser(`racer${i}`)));
    await Promise.all(racers.map((r) => rsvp(r, party.id, { status: "going" })));
    expect(await goingCount(party.id)).toBe(1);
  });

  it("re-saving an RSVP (guests, message) keeps a spot already held, even when the party is full", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host, { capacity: 1 });
    await rsvp(guest, party.id);
    expect(await goingCount(party.id)).toBe(1); // the guest fills the party
    // The same upsert the app's rsvp action sends.
    const { data, error } = await guest.client.from("event_attendees").upsert({ event_id: party.id, user_id: guest.id, status: "going", guests: 2, message: "bringing two" }, { onConflict: "event_id,user_id" }).select("status, guests").single();
    expect(error).toBeNull();
    expect(data).toEqual({ status: "going", guests: 2 });
    expect(await goingCount(party.id)).toBe(1);
  });

  it("the waitlist still moves up when a spot frees, oldest first", async () => {
    const host = await createTestUser("host");
    const a = await createTestUser("a");
    const b = await createTestUser("b");
    const c = await createTestUser("c");
    const party = await createTestParty(host, { capacity: 1 });
    await rsvp(a, party.id);
    await rsvp(b, party.id); // lands on the waitlist
    await rsvp(c, party.id);
    expect(await statusOf(b.id, party.id)).toBe("waitlist");
    await a.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", a.id);
    expect(await statusOf(b.id, party.id)).toBe("going");
    expect(await statusOf(c.id, party.id)).toBe("waitlist");
  });

  it("leaving and rejoining the waitlist goes to the back of the line", async () => {
    const host = await createTestUser("host");
    const [a, b, c] = await Promise.all(["a", "b", "c"].map((l) => createTestUser(l)));
    const party = await createTestParty(host, { capacity: 1 });
    await rsvp(a, party.id);
    await rsvp(b, party.id);
    await rsvp(c, party.id);
    // b steps out and back in: now behind c.
    await b.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", b.id);
    await b.client.from("event_attendees").update({ status: "waitlist" }).eq("event_id", party.id).eq("user_id", b.id);
    await a.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", a.id);
    expect(await statusOf(c.id, party.id)).toBe("going");
    expect(await statusOf(b.id, party.id)).toBe("waitlist");
  });
});

describe("which parties can be joined", () => {
  it.each(["cancelled", "draft", "completed"] as const)("not a %s party", async (status) => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    await adminClient().from("events").update({ status }).eq("id", party.id);
    const { error } = await rsvp(guest, party.id);
    expect(error).not.toBeNull();
    expect(await statusOf(guest.id, party.id)).toBeNull();
  });

  it("not a party that has already ended", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host, { start_time: at(-5), end_time: at(-2) });
    const { error } = await rsvp(guest, party.id);
    expect(error).not.toBeNull();
  });

  it("a party that has started but not ended is still open", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host, { start_time: at(-1), end_time: at(2) });
    const { data, error } = await rsvp(guest, party.id);
    expect(error).toBeNull();
    expect(data?.status).toBe("going");
  });

  it("cancelling is always allowed, even after the party is cancelled or over", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    await rsvp(guest, party.id);
    await adminClient().from("events").update({ status: "cancelled" }).eq("id", party.id);
    const { error } = await guest.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", guest.id);
    expect(error).toBeNull();
    expect(await statusOf(guest.id, party.id)).toBe("cancelled");
  });
});

describe("an RSVP row can't be bent into something else", () => {
  it("can't be moved to another party (which would skip approval, blocks and capacity)", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const open = await createTestParty(host);
    const approvalOnly = await createTestParty(host, { join_mode: "approval", address: PRIVATE_ADDRESS });
    await rsvp(guest, open.id);
    await guest.client.from("event_attendees").update({ event_id: approvalOnly.id }).eq("event_id", open.id).eq("user_id", guest.id);
    expect(await statusOf(guest.id, approvalOnly.id)).toBeNull();
    const { data: where } = await guest.client.from("event_locations").select("address").eq("event_id", approvalOnly.id);
    expect(where ?? []).toEqual([]);
  });

  it("can't be made for, or edited as, someone else", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const other = await createTestUser("other");
    const party = await createTestParty(host);
    const forged = await guest.client.from("event_attendees").insert({ event_id: party.id, user_id: other.id, status: "going" });
    expect(forged.error).not.toBeNull();
    await rsvp(other, party.id);
    const kick = await guest.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", other.id).select();
    expect(kick.data ?? []).toEqual([]);
    const del = await guest.client.from("event_attendees").delete().eq("event_id", party.id).eq("user_id", other.id).select();
    expect(del.data ?? []).toEqual([]);
    expect(await statusOf(other.id, party.id)).toBe("going");
  });

  it("can't jump the waitlist by back-dating itself", async () => {
    const host = await createTestUser("host");
    const [a, b, c] = await Promise.all(["a", "b", "c"].map((l) => createTestUser(l)));
    const party = await createTestParty(host, { capacity: 1 });
    await rsvp(a, party.id);
    await rsvp(b, party.id);
    await rsvp(c, party.id);
    await c.client.from("event_attendees").update({ joined_at: "2000-01-01T00:00:00Z" }).eq("event_id", party.id).eq("user_id", c.id);
    await a.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", a.id);
    expect(await statusOf(b.id, party.id)).toBe("going");
    expect(await statusOf(c.id, party.id)).toBe("waitlist");
  });

  it("can't claim a silly number of extra guests", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    await rsvp(guest, party.id, { guests: 500 });
    const { data } = await adminClient().from("event_attendees").select("guests").eq("event_id", party.id).eq("user_id", guest.id).maybeSingle();
    expect(data?.guests ?? 0).toBeLessThanOrEqual(4);
  });

  it("can't mark itself checked in", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host, { start_time: at(-1), end_time: at(2) });
    await guest.client.from("event_attendees").insert({ event_id: party.id, user_id: guest.id, status: "going", checked_in_at: new Date().toISOString() });
    await guest.client.from("event_attendees").update({ checked_in_at: new Date().toISOString() }).eq("event_id", party.id).eq("user_id", guest.id);
    const { data } = await adminClient().from("event_attendees").select("checked_in_at").eq("event_id", party.id).eq("user_id", guest.id).single();
    expect(data!.checked_in_at).toBeNull();
  });
});

describe("request to join", () => {
  let w: World;
  beforeAll(async () => {
    w = await buildWorld();
  });

  it("nobody can approve themselves, whatever status they write", async () => {
    for (const status of ["going", "waitlist"]) {
      await w.requested.client.from("event_attendees").update({ status }).eq("id", w.rows.requested);
      expect(await statusOf(w.requested.id, w.party.id)).toBe("requested");
    }
  });

  it("a declined guest stays declined", async () => {
    for (const status of ["requested", "going", "waitlist", "cancelled"]) {
      const { error } = await w.declined.client.from("event_attendees").update({ status }).eq("id", w.rows.declined);
      expect(error?.message, status).toContain("The host declined this request.");
    }
    expect(await statusOf(w.declined.id, w.party.id)).toBe("declined");
  });

  it("an approved guest on the waitlist can't take a spot themselves", async () => {
    await w.waitlisted.client.from("event_attendees").update({ status: "going" }).eq("id", w.rows.waitlisted);
    expect(await statusOf(w.waitlisted.id, w.party.id)).toBe("waitlist");
  });

  it("only the host can answer a request", async () => {
    for (const user of [w.requested, w.going, w.stranger, w.blocked]) {
      const { error } = await user.client.rpc("respond_to_request", { p_attendee_id: w.rows.requested, p_approve: true });
      expect(error, user.username).not.toBeNull();
    }
    expect(await statusOf(w.requested.id, w.party.id)).toBe("requested");
  });

  it("the host can't quietly edit a guest's RSVP row either: only approve or decline", async () => {
    const upd = await w.host.client.from("event_attendees").update({ message: "edited by host" }).eq("id", w.rows.going).select();
    expect(upd.data ?? []).toEqual([]);
  });

  it("nobody can be 'declined' or 'requested' on an open party", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    for (const status of ["requested", "declined"]) {
      const { error } = await rsvp(guest, party.id, { status });
      expect(error, status).not.toBeNull();
    }
  });
});

describe("a blocked user", () => {
  let w: World;
  beforeAll(async () => {
    w = await buildWorld();
  });

  it("can't RSVP to the blocker's parties, and the blocker can't RSVP to theirs", async () => {
    const open = await createTestParty(w.host);
    for (const status of ["going", "waitlist", "requested"]) {
      const { error } = await rsvp(w.blocked, open.id, { status });
      expect(error, status).not.toBeNull();
    }
    const theirs = await createTestParty(w.blocked);
    expect((await rsvp(w.host, theirs.id)).error).not.toBeNull();
  });

  it("can't follow or be followed by the blocker", async () => {
    const a = await w.blocked.client.from("follows").insert({ follower_id: w.blocked.id, following_id: w.host.id });
    const b = await w.host.client.from("follows").insert({ follower_id: w.host.id, following_id: w.blocked.id });
    expect(a.error).not.toBeNull();
    expect(b.error).not.toBeNull();
  });

  it("can't start a DM with the blocker", async () => {
    const id = crypto.randomUUID();
    await w.blocked.client.from("conversations").insert({ id, type: "dm" });
    await w.blocked.client.from("conversation_participants").insert({ conversation_id: id, user_id: w.blocked.id });
    const { error } = await w.blocked.client.from("conversation_participants").insert({ conversation_id: id, user_id: w.host.id });
    expect(error).not.toBeNull();
  });
});

describe("the app saves RSVPs as an upsert", () => {
  const save = (user: Awaited<ReturnType<typeof createTestUser>>, partyId: string, status: string) =>
    user.client
      .from("event_attendees")
      .upsert({ event_id: partyId, user_id: user.id, status, guests: 0, message: null }, { onConflict: "event_id,user_id" })
      .select("status")
      .single();

  it("coming back after cancelling follows the same rules as a first RSVP", async () => {
    const host = await createTestUser("host");
    const flaky = await createTestUser("flaky");
    const other = await createTestUser("other");
    const party = await createTestParty(host, { capacity: 1 });
    expect((await save(flaky, party.id, "going")).data?.status).toBe("going");
    await flaky.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", flaky.id);
    // Room again: straight back in.
    expect((await save(flaky, party.id, "going")).data?.status).toBe("going");
    await flaky.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", flaky.id);
    // Someone else takes the spot: now it's the waitlist.
    expect((await save(other, party.id, "going")).data?.status).toBe("going");
    expect((await save(flaky, party.id, "going")).data?.status).toBe("waitlist");
    // And not at all once the party is cancelled.
    await adminClient().from("events").update({ status: "cancelled" }).eq("id", party.id);
    await flaky.client.from("event_attendees").update({ status: "cancelled" }).eq("event_id", party.id).eq("user_id", flaky.id);
    expect((await save(flaky, party.id, "going")).error).not.toBeNull();
  });
});
