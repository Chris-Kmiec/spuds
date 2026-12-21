/**
 * The "share it again" nudge for hosts (migration 00044): the right parties,
 * once each, in plain words.
 */
import { describe, expect, it } from "vitest";
import { createTestParty, createTestUser, rsvp } from "../support/supabase";
import { sql } from "../support/world";

const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const nudges = (hostId: string) =>
  sql<{ event_id: string; body: string; link: string }>(
    `select event_id, body, link from notifications where user_id = '${hostId}' and type = 'share_again' order by created_at`,
  );
const run = () => sql(`select public.send_share_again_nudges()`);

describe("send_share_again_nudges", () => {
  it("nudges the host of a party tomorrow that still has spots, once", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host, {
      title: "Catan night",
      capacity: 4,
      start_time: inHours(20),
      end_time: inHours(23),
      timezone: "America/Detroit",
    });
    await rsvp(guest, party.id);

    await run();
    const first = await nudges(host.id);
    expect(first).toHaveLength(1);
    expect(first[0].event_id).toBe(party.id);
    expect(first[0].body).toMatch(/^Catan night starts \w{3} at \d{1,2}:\d{2} (AM|PM) with 3 spots open\. Share it once more\?$/);
    expect(first[0].link).toBe(`/events/${party.id}/share`);

    await run();
    expect(await nudges(host.id)).toHaveLength(1);
  });

  it("says 'spot' when one is left", async () => {
    const host = await createTestUser("host");
    const party = await createTestParty(host, { capacity: 2, start_time: inHours(10), end_time: inHours(12) });
    await rsvp(await createTestUser("g"), party.id);
    await run();
    expect((await nudges(host.id))[0].body).toMatch(/with 1 spot open\./);
  });

  it("leaves alone parties that are full, too soon, too far off, past, cancelled or drafts", async () => {
    const host = await createTestUser("host");
    const full = await createTestParty(host, { capacity: 1, start_time: inHours(20), end_time: inHours(22) });
    await rsvp(await createTestUser("g"), full.id);
    await createTestParty(host, { start_time: inHours(2), end_time: inHours(4) }); // too late to help
    await createTestParty(host, { start_time: inHours(48), end_time: inHours(50) }); // not yet
    await createTestParty(host, { start_time: inHours(20), end_time: inHours(22), status: "cancelled" });
    await createTestParty(host, { start_time: inHours(20), end_time: inHours(22), status: "draft" });
    await run();
    expect(await nudges(host.id)).toEqual([]);
  });

  it("never nudges about demo parties, and members can't run it", async () => {
    await run();
    const demo = await sql<{ n: string }>(
      `select count(*) as n from notifications n join events e on e.id = n.event_id where n.type = 'share_again' and e.demo`,
    );
    expect(Number(demo[0].n)).toBe(0);
    const user = await createTestUser("member");
    expect((await user.client.rpc("send_share_again_nudges")).error).not.toBeNull();
  });

  it("is scheduled hourly", async () => {
    const jobs = await sql<{ schedule: string }>(`select schedule from cron.job where jobname = 'share-again-nudges'`);
    expect(jobs).toEqual([{ schedule: "50 * * * *" }]);
  });
});
