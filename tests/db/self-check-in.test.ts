/**
 * "I'm here" (migration 00046): a going guest checks themselves in during
 * the party, and nobody can do it for anyone else or outside the hours.
 */
import { describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestParty, createTestUser, rsvp, type TestUser } from "../support/supabase";
import { sql } from "../support/world";

const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const row = async (userId: string, partyId: string) =>
  (await sql<{ id: string; at: Date | null; by: string | null }>(
    `select id, checked_in_at as at, checked_in_by as by from event_attendees where user_id = '${userId}' and event_id = '${partyId}'`,
  ))[0];
const tap = (user: TestUser, partyId: string, here = true) =>
  user.client.rpc("check_in_myself", { p_event: partyId, p_here: here });
/** A party that started ten minutes ago and runs two more hours. */
const liveParty = (host: TestUser, extra = {}) =>
  createTestParty(host, { start_time: inMinutes(-10), end_time: inMinutes(120), ...extra });

describe("check_in_myself", () => {
  it("checks a going guest in, once, and remembers they did it themselves", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await liveParty(host);
    await rsvp(guest, party.id);

    const first = await tap(guest, party.id);
    expect(first.error).toBeNull();
    const saved = await row(guest.id, party.id);
    expect(saved.by).toBe("self");
    expect(Math.abs(saved.at!.getTime() - Date.now())).toBeLessThan(60_000);

    // A second tap keeps the first time.
    await new Promise((r) => setTimeout(r, 30));
    await tap(guest, party.id);
    expect((await row(guest.id, party.id)).at).toEqual(saved.at);
  });

  it("can be undone by the guest", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await liveParty(host);
    await rsvp(guest, party.id);
    await tap(guest, party.id);
    expect((await tap(guest, party.id, false)).error).toBeNull();
    expect(await row(guest.id, party.id)).toMatchObject({ at: null, by: null });
  });

  it("opens 30 minutes before the start and closes when the party ends", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");

    const tooEarly = await createTestParty(host, { start_time: inMinutes(45), end_time: inMinutes(200) });
    await rsvp(guest, tooEarly.id);
    expect((await tap(guest, tooEarly.id)).error?.message).toMatch(/opens 30 minutes before/);

    const soon = await createTestParty(host, { start_time: inMinutes(20), end_time: inMinutes(200) });
    await rsvp(guest, soon.id);
    expect((await tap(guest, soon.id)).error).toBeNull();

    // Over: set up while upcoming, then moved into the past.
    const over = await createTestParty(host);
    await rsvp(guest, over.id);
    await adminClient().from("events").update({ start_time: inMinutes(-300), end_time: inMinutes(-5) }).eq("id", over.id);
    expect((await tap(guest, over.id)).error?.message).toMatch(/has ended/);

    // No end time: four hours from the start.
    const open = await createTestParty(host);
    await rsvp(guest, open.id);
    await adminClient().from("events").update({ start_time: inMinutes(-200), end_time: null }).eq("id", open.id);
    expect((await tap(guest, open.id)).error).toBeNull();
    await adminClient().from("events").update({ start_time: inMinutes(-250) }).eq("id", open.id);
    expect((await tap(guest, open.id, false)).error?.message).toMatch(/has ended/);
  });

  it("is only for guests who are going: not strangers, the waitlist, requests, or signed-out visitors", async () => {
    const host = await createTestUser("host");
    const full = await liveParty(host, { capacity: 1 });
    const approval = await liveParty(host, { join_mode: "approval" });
    const going = await createTestUser("going");
    const waiting = await createTestUser("waiting");
    const asking = await createTestUser("asking");
    const stranger = await createTestUser("stranger");
    await rsvp(going, full.id);
    await rsvp(waiting, full.id);
    await rsvp(asking, approval.id);

    for (const [who, user, id] of [
      ["stranger", stranger, full.id],
      ["waitlisted", waiting, full.id],
      ["awaiting approval", asking, approval.id],
    ] as const) {
      expect((await tap(user, id)).error?.message, who).toMatch(/Only guests who are going/);
    }
    expect((await anonClient().rpc("check_in_myself", { p_event: full.id })).error).not.toBeNull();
    const none = await sql<{ n: string }>(
      `select count(*) as n from event_attendees where event_id in ('${full.id}', '${approval.id}') and checked_in_at is not null`,
    );
    expect(Number(none[0].n)).toBe(0);
  });

  it("doesn't work for a cancelled party", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await liveParty(host);
    await rsvp(guest, party.id);
    await host.client.from("events").update({ status: "cancelled" }).eq("id", party.id);
    expect((await tap(guest, party.id)).error?.message).toMatch(/isn't running/);
  });

  it("can't be faked by writing the row, for yourself or anyone else", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const other = await createTestUser("other");
    const party = await createTestParty(host); // two days away: check-in is closed
    await rsvp(guest, party.id);
    await rsvp(other, party.id);

    await guest.client
      .from("event_attendees")
      .update({ checked_in_at: new Date().toISOString(), checked_in_by: "host" })
      .eq("event_id", party.id)
      .eq("user_id", guest.id);
    await guest.client
      .from("event_attendees")
      .update({ checked_in_at: new Date().toISOString(), checked_in_by: "self" })
      .eq("event_id", party.id)
      .eq("user_id", other.id);
    expect(await row(guest.id, party.id)).toMatchObject({ at: null, by: null });
    expect(await row(other.id, party.id)).toMatchObject({ at: null, by: null });
  });
});

describe("the host's check-in alongside it", () => {
  it("the host can undo a guest's own check-in, and confirm one", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await liveParty(host);
    await rsvp(guest, party.id);
    await tap(guest, party.id);
    const { id } = await row(guest.id, party.id);

    // Confirming keeps the arrival time and marks it host-confirmed.
    const before = (await row(guest.id, party.id)).at;
    expect((await host.client.rpc("set_attendance", { p_attendee_id: id, p_present: true })).error).toBeNull();
    expect(await row(guest.id, party.id)).toMatchObject({ at: before, by: "host" });

    expect((await host.client.rpc("set_attendance", { p_attendee_id: id, p_present: false })).error).toBeNull();
    expect(await row(guest.id, party.id)).toMatchObject({ at: null, by: null });
  });

  it("a guest can't undo a check-in the host made", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await liveParty(host);
    await rsvp(guest, party.id);
    const { id } = await row(guest.id, party.id);
    await host.client.rpc("set_attendance", { p_attendee_id: id, p_present: true });
    expect((await tap(guest, party.id, false)).error?.message).toMatch(/The host checked you in/);
    expect((await row(guest.id, party.id)).by).toBe("host");
    // Tapping "I'm here" again is harmless and stays host-confirmed.
    expect((await tap(guest, party.id)).error).toBeNull();
    expect((await row(guest.id, party.id)).by).toBe("host");
  });
});
