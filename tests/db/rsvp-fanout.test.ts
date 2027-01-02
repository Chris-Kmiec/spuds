/**
 * "Your people are going" alerts at scale (migration 00054). A guest with
 * many followers must be able to RSVP in one small write; their followers
 * are told by a job a minute later, under exactly the rules the inline path
 * follows (public upcoming party, not the host, not already going, never
 * across a block, one alert per party). Emails keep today's rules: the six
 * emailing types only, opt-outs never, friend_going at most once per person
 * per 20 hours.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createTestParty, createTestUser, rsvp, type TestUser } from "../support/supabase";
import { sql } from "../support/world";

const INLINE_LIMIT = 20; // mirrors inline_limit in private.notify_followers_going()

type Alert = { body: string; link: string; actor_id: string; emailed: boolean };
const alertsFor = (user: TestUser, partyId: string) =>
  sql<Alert>(
    `select body, link, actor_id, emailed_at is not null as emailed
       from notifications where user_id = '${user.id}' and event_id = '${partyId}' and type = 'friend_going'`,
  );
const jobs = () => sql<{ event_id: string; user_id: string }>(`select event_id, user_id from private.follower_alert_jobs`);
const drain = () => sql<{ n: number }>(`select private.send_follower_alerts() as n`);
const follow = async (follower: TestUser, followed: TestUser) => {
  const { error } = await follower.client
    .from("follows")
    .insert({ follower_id: follower.id, following_id: followed.id });
  if (error) throw new Error(`follow: ${error.message}`);
};
const block = async (blocker: TestUser, blocked: TestUser) => {
  const { error } = await blocker.client
    .from("blocks")
    .insert({ blocker_id: blocker.id, blocked_id: blocked.id });
  if (error) throw new Error(`block: ${error.message}`);
};

let host: TestUser, guest: TestUser, follower: TestUser, optedOut: TestUser;
let blockedByGuest: TestUser, blockerOfGuest: TestUser, blockedByHost: TestUser;
let alreadyGoing: TestUser, stranger: TestUser;
let fillers: TestUser[];
let party: Awaited<ReturnType<typeof createTestParty>>;

beforeAll(async () => {
  // Emails are assembled by the database and handed to pg_net; the endpoint
  // only has to exist for the trigger to run its course.
  await sql(
    `insert into private.email_config (id, endpoint, secret)
     values (1, 'http://127.0.0.1:9/notify', 'test') on conflict (id) do nothing`,
  );
  [host, guest, follower, optedOut, blockedByGuest, blockerOfGuest, blockedByHost, alreadyGoing, stranger] =
    await Promise.all(
      ["host", "guest", "follower", "optedout", "blockedbyguest", "blockerofguest", "blockedbyhost", "alreadygoing", "stranger"].map(
        (n) => createTestUser(n, n === "guest" ? { displayName: "Gus Guest" } : {}),
      ),
    );
  // A block between two people removes their follows (00024), so only the
  // host's block leaves a follower for the job to skip; the other two make
  // sure nothing slips through anyway.
  const named = [follower, optedOut, blockedByGuest, blockerOfGuest, blockedByHost, alreadyGoing];
  const stillFollowing = 4; // follower, optedOut, blockedByHost, alreadyGoing
  fillers = await Promise.all(
    Array.from({ length: INLINE_LIMIT + 1 - stillFollowing }, (_, i) => createTestUser(`filler${i}`)),
  );
  await Promise.all([...named, ...fillers].map((f) => follow(f, guest)));
  await Promise.all([block(guest, blockedByGuest), block(blockerOfGuest, guest), block(host, blockedByHost)]);
  const [{ n }] = await sql<{ n: string }>(`select count(*) as n from follows where following_id = '${guest.id}'`);
  expect(Number(n)).toBe(INLINE_LIMIT + 1);
  await sql(`update profile_private set email_opt_in = false where user_id = '${optedOut.id}'`);
  party = await createTestParty(host, { title: "Big Smash night", capacity: 50 });
  expect((await rsvp(alreadyGoing, party.id)).error).toBeNull();
}, 60_000);

describe("a guest with more than 20 followers", () => {
  it("RSVPs with one small write: the alerts are queued, not written in the transaction", async () => {
    const { data, error } = await rsvp(guest, party.id);
    expect(error).toBeNull();
    expect(data?.status).toBe("going");
    expect(await alertsFor(follower, party.id)).toEqual([]);
    expect(await jobs()).toEqual([{ event_id: party.id, user_id: guest.id }]);
  });

  it("the job tells followers under the same rules as before, then is done", async () => {
    await drain();
    expect(await jobs()).toEqual([]);

    const told = await alertsFor(follower, party.id);
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({
      body: `Gus Guest is going to ${party.title}`,
      link: `/events/${party.id}`,
      actor_id: guest.id,
    });
    for (const f of fillers) expect(await alertsFor(f, party.id), f.username).toHaveLength(1);

    // Nothing across a block, in either direction, nor across the host's block.
    expect(await alertsFor(blockedByGuest, party.id), "blocked by the guest").toEqual([]);
    expect(await alertsFor(blockerOfGuest, party.id), "blocked the guest").toEqual([]);
    expect(await alertsFor(blockedByHost, party.id), "blocked by the host").toEqual([]);
    // People who already know, and people with no connection.
    expect(await alertsFor(alreadyGoing, party.id), "already going").toEqual([]);
    expect(await alertsFor(host, party.id), "host").toEqual([]);
    expect(await alertsFor(stranger, party.id), "stranger").toEqual([]);

    // Running again changes nothing.
    await drain();
    expect(await alertsFor(follower, party.id)).toHaveLength(1);
  });

  it("emails the alert once per person per 20 hours, never to someone opted out", async () => {
    expect((await alertsFor(follower, party.id))[0].emailed).toBe(true);
    expect((await alertsFor(optedOut, party.id))[0].emailed).toBe(false);

    const second = await createTestParty(host, { title: "Second Smash night", capacity: 50 });
    expect((await rsvp(guest, second.id)).error).toBeNull();
    await drain();
    const again = await alertsFor(follower, second.id);
    expect(again).toHaveLength(1);
    expect(again[0].emailed).toBe(false); // in-app only: they were emailed today already
  });

  it("the host still gets the new-RSVP email", async () => {
    const rows = await sql<{ emailed: boolean }>(
      `select emailed_at is not null as emailed from notifications
        where user_id = '${host.id}' and actor_id = '${guest.id}' and event_id = '${party.id}' and type = 'new_rsvp'`,
    );
    expect(rows).toEqual([{ emailed: true }]);
  });

  it("does not tell anyone if the guest has cancelled by the time the job runs", async () => {
    const third = await createTestParty(host, { title: "Third Smash night", capacity: 50 });
    expect((await rsvp(guest, third.id)).error).toBeNull();
    expect(await jobs()).toHaveLength(1);
    const { error } = await guest.client
      .from("event_attendees")
      .update({ status: "cancelled" })
      .eq("event_id", third.id)
      .eq("user_id", guest.id);
    expect(error).toBeNull();
    await drain();
    expect(await jobs()).toEqual([]);
    expect(await alertsFor(follower, third.id)).toEqual([]);
  });
});

describe("a guest with a few followers (every account today)", () => {
  it("is unchanged: followers are told in the same transaction, never across a block", async () => {
    const small = await createTestUser("small", { displayName: "Sam Small" });
    const fan = await createTestUser("fan");
    const blockedFan = await createTestUser("blockedfan");
    await Promise.all([follow(fan, small), follow(blockedFan, small)]);
    await block(small, blockedFan);
    const p = await createTestParty(host, { title: "Small Smash night" });

    expect((await rsvp(small, p.id)).error).toBeNull();
    expect(await jobs()).toEqual([]);
    const told = await alertsFor(fan, p.id);
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ body: `Sam Small is going to ${p.title}`, actor_id: small.id, emailed: true });
    expect(await alertsFor(blockedFan, p.id)).toEqual([]);

    // A type that never emails (someone followed you) leaves no email.
    const follows = await sql<{ emailed: boolean }>(
      `select emailed_at is not null as emailed from notifications
        where user_id = '${small.id}' and type = 'new_follow'`,
    );
    expect(follows.length).toBeGreaterThan(0);
    expect(follows.every((r) => !r.emailed)).toBe(true);
  });
});
