/**
 * The standard cast for database security tests: one approval party with a
 * person in every position the rules distinguish.
 *
 *   host        runs the party
 *   going       asked, was approved, has a spot
 *   waitlisted  asked, was approved while the party was full
 *   requested   asked, still waiting for an answer
 *   declined    asked, was turned down
 *   blocked     blocked by the host
 *   stranger    signed in, nothing to do with the party
 *   (a logged-out visitor is `anonClient()`)
 *
 * Built through the same API calls the app makes, so the triggers and
 * policies under test are the ones that put everyone where they are.
 */
import { Client } from "pg";
import {
  adminClient,
  createTestParty,
  createTestUser,
  rsvp,
  type TestUser,
} from "./supabase";

export const PRIVATE_ADDRESS = "17 Hidden Ln, Ferndale, MI";

export type World = {
  host: TestUser;
  going: TestUser;
  waitlisted: TestUser;
  requested: TestUser;
  declined: TestUser;
  blocked: TestUser;
  stranger: TestUser;
  party: { id: string; title: string };
  /** The party's chat. */
  chatId: string;
  /** event_attendees row ids by role. */
  rows: Record<"going" | "waitlisted" | "requested" | "declined", string>;
};

export async function buildWorld(): Promise<World> {
  const [host, going, waitlisted, requested, declined, blocked, stranger] = await Promise.all(
    ["host", "going", "waitlisted", "requested", "declined", "blocked", "stranger"].map((label) =>
      createTestUser(label),
    ),
  );
  const party = await createTestParty(host, {
    join_mode: "approval",
    capacity: 1,
    address: PRIVATE_ADDRESS,
  });

  const rows = {} as World["rows"];
  for (const [role, user] of [
    ["going", going],
    ["waitlisted", waitlisted],
    ["requested", requested],
    ["declined", declined],
  ] as const) {
    const { data, error } = await rsvp(user, party.id, { message: `hi from ${role}` });
    if (error || !data) throw new Error(`world: ${role} could not request: ${error?.message}`);
    rows[role] = data.id;
  }
  const respond = async (row: string, approve: boolean) => {
    const { error } = await host.client.rpc("respond_to_request", {
      p_attendee_id: row,
      p_approve: approve,
    });
    if (error) throw new Error(`world: respond_to_request: ${error.message}`);
  };
  await respond(rows.going, true); // takes the only spot
  await respond(rows.waitlisted, true); // full now, so: waitlist
  await respond(rows.declined, false);

  const { error: blockError } = await host.client
    .from("blocks")
    .insert({ blocker_id: host.id, blocked_id: blocked.id });
  if (blockError) throw new Error(`world: block: ${blockError.message}`);

  const { data: chat } = await adminClient()
    .from("conversations")
    .select("id")
    .eq("event_id", party.id)
    .single();
  await host.client
    .from("messages")
    .insert({ conversation_id: chat!.id, sender_id: host.id, content: "Door code is 4821" });

  return { host, going, waitlisted, requested, declined, blocked, stranger, party, chatId: chat!.id, rows };
}

/** Everyone in the world who is signed in, with a label for failure messages. */
export function everyone(w: World): [string, TestUser][] {
  return [
    ["host", w.host],
    ["going guest", w.going],
    ["waitlisted guest", w.waitlisted],
    ["requested guest", w.requested],
    ["declined guest", w.declined],
    ["blocked user", w.blocked],
    ["stranger", w.stranger],
  ];
}

/** A direct Postgres connection, for reading the catalog. Local only. */
export async function sql<T extends Record<string, unknown>>(query: string): Promise<T[]> {
  const url = process.env.TEST_DB_URL;
  if (!url) throw new Error("TEST_DB_URL is not set. Run `npm run db:env`.");
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`Refusing to connect to ${host}: database tests are local only.`);
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query(query)).rows as T[];
  } finally {
    await client.end();
  }
}

/** The status of someone's RSVP, read with the service role. */
export async function statusOf(userId: string, partyId: string) {
  const { data } = await adminClient()
    .from("event_attendees")
    .select("status")
    .eq("event_id", partyId)
    .eq("user_id", userId)
    .maybeSingle();
  return data?.status ?? null;
}
