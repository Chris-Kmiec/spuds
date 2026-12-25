/**
 * host_stats feeds the rating shown on Discover cards, party pages and
 * profiles. It must count each party and each review exactly once however
 * many of either a host has: migration 00030 fixed reviews being counted
 * once per party, and migration 00049 stopped the parties-times-reviews
 * join altogether. These cases pin the numbers down.
 */
import { describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestParty, createTestUser, type TestUser } from "../support/supabase";

const HOUR = 60 * 60 * 1000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

/** A published party that ended two hours ago, with each guest having had a spot. */
async function pastPartyWith(host: TestUser, guests: TestUser[]) {
  const party = await createTestParty(host);
  for (const guest of guests) {
    const { error } = await adminClient()
      .from("event_attendees")
      .insert({ event_id: party.id, user_id: guest.id, status: "going" });
    if (error) throw new Error(error.message);
  }
  await adminClient().from("events").update({ start_time: at(-5), end_time: at(-2) }).eq("id", party.id);
  return party;
}

async function review(who: TestUser, hostId: string, partyId: string, rating: number) {
  const { error } = await who.client
    .from("reviews")
    .insert({ reviewer_id: who.id, reviewed_user_id: hostId, event_id: partyId, rating });
  if (error) throw new Error(error.message);
}

async function statsFor(hostId: string) {
  const { data, error } = await anonClient().from("host_stats").select("*").eq("host_id", hostId).single();
  if (error) throw new Error(error.message);
  return {
    host_id: data.host_id as string,
    events_hosted: Number(data.events_hosted),
    avg_rating: Number(data.avg_rating),
    review_count: Number(data.review_count),
  };
}

describe("host_stats", () => {
  it("a brand-new member has a row of zeros", async () => {
    const host = await createTestUser("host");
    expect(await statsFor(host.id)).toEqual({ host_id: host.id, events_hosted: 0, avg_rating: 0, review_count: 0 });
  });

  it("counts published and completed parties, not drafts or cancelled ones, and no reviews means 0.00", async () => {
    const host = await createTestUser("host");
    await createTestParty(host);
    await createTestParty(host, { status: "completed" });
    await createTestParty(host, { status: "draft" });
    await createTestParty(host, { status: "cancelled" });
    expect(await statsFor(host.id)).toEqual({ host_id: host.id, events_hosted: 2, avg_rating: 0, review_count: 0 });
  });

  it("counts each review once however many parties the host has, and averages to two decimals", async () => {
    const host = await createTestUser("host");
    const [a, b, c] = await Promise.all([createTestUser("a"), createTestUser("b"), createTestUser("c")]);
    // Four parties; reviews come from three different ones.
    const p1 = await pastPartyWith(host, [a]);
    const p2 = await pastPartyWith(host, [b]);
    const p3 = await pastPartyWith(host, [c]);
    await createTestParty(host);
    await review(a, host.id, p1.id, 5);
    await review(b, host.id, p2.id, 4);
    await review(c, host.id, p3.id, 2);

    const stats = await statsFor(host.id);
    // The old join would have shown 3 reviews x 4 parties = 12.
    expect(stats.review_count).toBe(3);
    expect(stats.events_hosted).toBe(4);
    // (5 + 4 + 2) / 3 = 3.666..., stored as numeric(3,2).
    expect(stats.avg_rating).toBe(3.67);
  });

  it("reviews of one host never count towards another, and the Discover lookup returns one row per host", async () => {
    const popular = await createTestUser("popular");
    const quiet = await createTestUser("quiet");
    const guest = await createTestUser("guest");
    const party = await pastPartyWith(popular, [guest]);
    await review(guest, popular.id, party.id, 4);

    const { data, error } = await anonClient()
      .from("host_stats")
      .select("host_id, avg_rating, review_count")
      .in("host_id", [popular.id, quiet.id])
      .order("host_id");
    if (error) throw new Error(error.message);
    const byHost = Object.fromEntries(
      (data ?? []).map((r) => [r.host_id as string, { avg: Number(r.avg_rating), n: Number(r.review_count) }]),
    );
    expect(Object.keys(byHost).sort()).toEqual([popular.id, quiet.id].sort());
    expect(byHost[popular.id]).toEqual({ avg: 4, n: 1 });
    expect(byHost[quiet.id]).toEqual({ avg: 0, n: 0 });
  });
});
