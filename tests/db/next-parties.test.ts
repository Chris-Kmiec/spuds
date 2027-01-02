/**
 * The hourly "create the next party" job (create_next_parties, migration
 * 00049): overlapping runs don't fail, and one broken series doesn't stop
 * the others.
 */
import { describe, expect, it } from "vitest";
import { adminClient, createTestParty, createTestUser, type TestUser } from "../support/supabase";
import { sql } from "../support/world";

const HOUR = 60 * 60 * 1000;

/** A weekly series whose latest party ended yesterday, so the job is due. */
async function dueSeries(host: TestUser) {
  const start = new Date(Date.now() - 27 * HOUR);
  const party = await createTestParty(host, {
    start_time: start.toISOString(),
    end_time: new Date(start.getTime() + 3 * HOUR).toISOString(),
  });
  const { error } = await host.client.rpc("set_party_repeat", {
    p_event_id: party.id,
    p_frequency: "weekly",
  });
  if (error) throw new Error(error.message);
  const { data } = await adminClient().from("events").select("series_id").eq("id", party.id).single();
  return { party, seriesId: data!.series_id as string };
}

async function partiesIn(seriesId: string) {
  const { data } = await adminClient()
    .from("events")
    .select("id, start_time")
    .eq("series_id", seriesId)
    .order("start_time");
  return data ?? [];
}

describe("create_next_parties", () => {
  it("runs that overlap all succeed and make exactly one next party", async () => {
    const host = await createTestUser("overlap");
    const { seriesId } = await dueSeries(host);

    const results = await Promise.all(
      Array.from({ length: 4 }, () => adminClient().rpc("create_next_parties")),
    );
    for (const { error } of results) expect(error).toBeNull();

    const parties = await partiesIn(seriesId);
    expect(parties).toHaveLength(2);
    expect(new Date(parties[1].start_time).getTime()).toBeGreaterThan(Date.now());
  });

  it("a series it can't handle is skipped, and the others still get their next party", async () => {
    const broken = await createTestUser("broken");
    const fine = await createTestUser("fine");
    const b = await dueSeries(broken);
    const f = await dueSeries(fine);
    // A timezone Postgres doesn't know makes next_party_start() throw. One
    // transaction, put right at the end, so no other test's job run meets it.
    await sql(`
      update events set timezone = 'Nowhere/Nonesuch' where id = '${b.party.id}';
      select create_next_parties();
      update party_series set active = false where id = '${b.seriesId}';
      update events set timezone = 'America/Chicago' where id = '${b.party.id}';
    `);

    expect(await partiesIn(b.seriesId)).toHaveLength(1);
    expect(await partiesIn(f.seriesId)).toHaveLength(2);
  });
});
