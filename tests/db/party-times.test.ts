/**
 * Two rules about when a party is on (migration 00051):
 *   - a timezone has to be one the database knows, because a made-up one
 *     breaks every page and job that formats the party's date;
 *   - a party with no end time runs for four hours. It isn't over the
 *     moment it starts.
 */
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { adminClient, createTestParty, createTestUser, rsvp } from "../support/supabase";
import { statusOf } from "../support/world";

const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

describe("a party's timezone", () => {
  it("can't be made up when the party is posted through the API", async () => {
    const host = await createTestUser("host");
    const { error } = await host.client.from("events").insert({
      host_id: host.id,
      title: `Bad zone ${randomUUID().slice(0, 8)}`,
      event_type: "gaming_party",
      games: ["Catan"],
      start_time: at(48),
      timezone: "Mars/Olympus",
      capacity: 4,
      status: "published",
    });
    expect(error?.message).toMatch(/timezone/i);
  });

  it("can't be changed to a made-up one, or to a rule Postgres accepts but a browser doesn't", async () => {
    const host = await createTestUser("host");
    const party = await createTestParty(host);
    for (const timezone of ["Mars/Olympus", "XYZ+5", ""]) {
      const { error } = await host.client.from("events").update({ timezone }).eq("id", party.id);
      expect(error?.message, timezone).toMatch(/timezone/i);
    }
    const { data } = await adminClient().from("events").select("timezone").eq("id", party.id).single();
    expect(data?.timezone).toBe("America/Chicago");
  });

  it("real ones still work", async () => {
    const host = await createTestUser("host");
    for (const timezone of ["America/Detroit", "Asia/Calcutta", "Europe/London", "UTC"]) {
      await expect(createTestParty(host, { timezone })).resolves.toBeTruthy();
    }
  });
});

describe("a party with no end time", () => {
  async function started(hoursAgo: number) {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host, { end_time: null });
    await rsvp(guest, party.id);
    await adminClient().from("events").update({ start_time: at(-hoursAgo) }).eq("id", party.id);
    const review = () =>
      guest.client.from("reviews").insert({
        event_id: party.id,
        reviewer_id: guest.id,
        reviewed_user_id: host.id,
        rating: 5,
      });
    return { host, guest, party, review };
  }

  it("still takes RSVPs an hour in, and stops after four", async () => {
    const late = await createTestUser("late");
    const on = await started(1);
    expect((await rsvp(late, on.party.id)).data?.status).toBe("going");
    const over = await started(5);
    expect((await rsvp(late, over.party.id)).error?.message).toMatch(/isn't open for RSVPs/);
    expect(await statusOf(late.id, over.party.id)).toBeNull();
  });

  it("can't be reviewed while it's on, and can be afterwards", async () => {
    expect((await (await started(1)).review()).error).not.toBeNull();
    expect((await (await started(5)).review()).error).toBeNull();
  });

  it("tells guests if the host calls it off an hour in", async () => {
    const { host, guest, party } = await started(1);
    await host.client.from("events").update({ status: "cancelled" }).eq("id", party.id);
    const { data } = await guest.client
      .from("notifications").select("type").eq("event_id", party.id).eq("type", "party_cancelled");
    expect(data).toHaveLength(1);
  });
});
