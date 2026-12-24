/**
 * The "your party is starting" prompt (migration 00047): the right guests,
 * at the right moment, once.
 */
import { describe, expect, it } from "vitest";
import { createTestParty, createTestUser, rsvp } from "../support/supabase";
import { sql } from "../support/world";

const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const prompts = (userId: string) =>
  sql<{ event_id: string; body: string; link: string }>(
    `select event_id, body, link from notifications where user_id = '${userId}' and type = 'party_starting'`,
  );
const run = () => sql(`select public.send_arrival_prompts()`);

describe("send_arrival_prompts", () => {
  it("prompts going guests when check-in opens, once, and not the host", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host, {
      title: "Catan night",
      start_time: inMinutes(20),
      end_time: inMinutes(200),
      timezone: "America/Detroit",
    });
    await rsvp(guest, party.id);

    await run();
    const first = await prompts(guest.id);
    expect(first).toHaveLength(1);
    expect(first[0].body).toMatch(/^Catan night starts at \d{1,2}:\d{2} (AM|PM)\. Tap I'm here when you arrive to see who's there\.$/);
    expect(first[0].link).toBe(`/events/${party.id}`);
    expect(await prompts(host.id)).toEqual([]);

    await run();
    expect(await prompts(guest.id)).toHaveLength(1);
  });

  it("skips guests already checked in, the waitlist, and people awaiting approval", async () => {
    const host = await createTestUser("host");
    const here = await createTestUser("here");
    const waiting = await createTestUser("waiting");
    const asking = await createTestUser("asking");
    const full = await createTestParty(host, { capacity: 1, start_time: inMinutes(-5), end_time: inMinutes(120) });
    const approval = await createTestParty(host, { join_mode: "approval", start_time: inMinutes(10), end_time: inMinutes(120) });
    await rsvp(here, full.id);
    await rsvp(waiting, full.id);
    await rsvp(asking, approval.id);
    await here.client.rpc("check_in_myself", { p_event: full.id });

    await run();
    for (const u of [here, waiting, asking]) expect(await prompts(u.id)).toEqual([]);
  });

  it("leaves alone parties that are too far off, well under way, cancelled or demos", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const later = await createTestParty(host, { start_time: inMinutes(90), end_time: inMinutes(200) });
    const cancelled = await createTestParty(host, { start_time: inMinutes(10), end_time: inMinutes(200) });
    const old = await createTestParty(host);
    for (const p of [later, cancelled, old]) await rsvp(guest, p.id);
    await host.client.from("events").update({ status: "cancelled" }).eq("id", cancelled.id);
    await sql(`update events set start_time = now() - interval '45 minutes', end_time = now() + interval '2 hours' where id = '${old.id}'`);

    await run();
    expect(await prompts(guest.id)).toEqual([]);
    const demo = await sql<{ n: string }>(
      `select count(*) as n from notifications n join events e on e.id = n.event_id where n.type = 'party_starting' and e.demo`,
    );
    expect(Number(demo[0].n)).toBe(0);
  });

  it("can't be run by members, and is scheduled every ten minutes", async () => {
    const user = await createTestUser("member");
    expect((await user.client.rpc("send_arrival_prompts")).error).not.toBeNull();
    const jobs = await sql<{ schedule: string }>(`select schedule from cron.job where jobname = 'arrival-prompts'`);
    expect(jobs).toEqual([{ schedule: "*/10 * * * *" }]);
  });
});
