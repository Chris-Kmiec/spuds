/**
 * Host ratings are the main trust signal on a party page, so a review has
 * to come from someone who actually had a spot at a party that happened.
 */
import { describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestParty, createTestUser, type TestUser } from "../support/supabase";

const HOUR = 60 * 60 * 1000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

/** A party that ended two hours ago, with `guest` having had a spot. */
async function pastPartyWith(host: TestUser, guests: [TestUser, string][]) {
  const party = await createTestParty(host);
  for (const [guest, status] of guests) {
    const { error } = await adminClient().from("event_attendees").insert({ event_id: party.id, user_id: guest.id, status });
    if (error) throw new Error(error.message);
  }
  await adminClient().from("events").update({ start_time: at(-5), end_time: at(-2) }).eq("id", party.id);
  return party;
}

const review = (who: TestUser, hostId: string, partyId: string, rating = 5) =>
  who.client.from("reviews").insert({ reviewer_id: who.id, reviewed_user_id: hostId, event_id: partyId, rating });

describe("reviews", () => {
  it("a guest who went can review the host once the party is over", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await pastPartyWith(host, [[guest, "going"]]);
    expect((await review(guest, host.id, party.id)).error).toBeNull();
    // Once.
    expect((await review(guest, host.id, party.id, 1)).error).not.toBeNull();
    const { data } = await anonClient().from("host_stats").select("review_count, avg_rating").eq("host_id", host.id).single();
    expect(Number(data!.review_count)).toBe(1);
    expect(Number(data!.avg_rating)).toBe(5);
  });

  it("someone who never had a spot can't review", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await pastPartyWith(host, [[guest, "going"]]);
    const stranger = await createTestUser("stranger");
    expect((await review(stranger, host.id, party.id, 1)).error).not.toBeNull();
  });

  it.each(["waitlist", "requested", "declined", "cancelled"])("a guest who was only '%s' can't review", async (status) => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await pastPartyWith(host, [[guest, status]]);
    expect((await review(guest, host.id, party.id)).error).not.toBeNull();
  });

  it("not before the party is over", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    await guest.client.from("event_attendees").insert({ event_id: party.id, user_id: guest.id, status: "going" });
    expect((await review(guest, host.id, party.id)).error).not.toBeNull();
  });

  it("only of that party's host", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const bystander = await createTestUser("bystander");
    const party = await pastPartyWith(host, [[guest, "going"]]);
    // A real attendee can't use this party to rate someone unrelated.
    expect((await review(guest, bystander.id, party.id, 1)).error).not.toBeNull();
  });

  it("not of yourself, not in someone else's name, not when logged out", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await pastPartyWith(host, [[guest, "going"]]);
    expect((await review(host, host.id, party.id)).error).not.toBeNull();
    const forged = await host.client.from("reviews").insert({ reviewer_id: guest.id, reviewed_user_id: host.id, event_id: party.id, rating: 5 });
    expect(forged.error).not.toBeNull();
    const anon = await anonClient().from("reviews").insert({ reviewer_id: guest.id, reviewed_user_id: host.id, event_id: party.id, rating: 5 });
    expect(anon.error).not.toBeNull();
  });

  it("can't be edited or deleted afterwards, by the reviewer or the host", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await pastPartyWith(host, [[guest, "going"]]);
    await review(guest, host.id, party.id, 2);
    for (const who of [guest, host]) {
      const upd = await who.client.from("reviews").update({ rating: 5 }).eq("event_id", party.id).select();
      expect(upd.data ?? []).toEqual([]);
      const del = await who.client.from("reviews").delete().eq("event_id", party.id).select();
      expect(del.data ?? []).toEqual([]);
    }
    const { data } = await adminClient().from("reviews").select("rating").eq("event_id", party.id);
    expect(data).toEqual([{ rating: 2 }]);
  });

  it("ratings outside 1 to 5 are refused", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await pastPartyWith(host, [[guest, "going"]]);
    expect((await review(guest, host.id, party.id, 6)).error).not.toBeNull();
    expect((await review(guest, host.id, party.id, 0)).error).not.toBeNull();
  });
});
