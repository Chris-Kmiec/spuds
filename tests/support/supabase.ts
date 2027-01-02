/**
 * Test fixtures for the local Supabase stack.
 *
 * Every test makes its own users and parties here, so tests never depend
 * on each other or on the order they run in. The demo seed
 * (supabase/seed.sql) is also loaded, but treat it as read-only scenery.
 *
 * The service-role key bypasses row-level security. It is used for setup
 * only; anything a test asserts about what a person can see or do must go
 * through `anonClient()` or a signed-in `TestUser.client`.
 */
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. Start the local stack with \`npm run db:start\`, then run \`npm run db:env\`.`,
    );
  }
  return value;
}

/** The local API URL. Throws for anything that isn't this machine. */
export function testUrl(): string {
  const url = required("NEXT_PUBLIC_SUPABASE_URL");
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(
      `Refusing to run database tests against ${host}. They create and delete data, so they only run against a local Supabase stack.`,
    );
  }
  return url;
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };

/** Bypasses row-level security. Setup and teardown only. */
export function adminClient(): SupabaseClient {
  return createClient(testUrl(), required("TEST_SUPABASE_SERVICE_ROLE_KEY"), options);
}

/** A logged-out visitor, exactly as the browser would be. */
export function anonClient(): SupabaseClient {
  return createClient(testUrl(), required("NEXT_PUBLIC_SUPABASE_ANON_KEY"), options);
}

/** A 1x1 picture, for uploads. */
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/** ISO time some minutes from now (negative for the past). */
export const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
/** ISO time some hours from now (negative for the past). */
export const inHours = (h: number) => inMinutes(h * 60);

export const TEST_PASSWORD = "spuds-test-pass-123";

export type TestUser = {
  id: string;
  email: string;
  username: string;
  password: string;
  /** Signed in as this user; subject to row-level security. */
  client: SupabaseClient;
};

/**
 * Creates a brand-new, onboarded user and signs them in.
 * `label` only makes the username readable in failures ("host", "guest").
 */
export async function createTestUser(
  label = "user",
  opts: { onboarded?: boolean; displayName?: string } = {},
): Promise<TestUser> {
  const admin = adminClient();
  const tag = randomUUID().slice(0, 8);
  const username = `t_${label}_${tag}`.toLowerCase();
  const email = `${username}@test.getspuds.com`;

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
    user_metadata: { username, display_name: opts.displayName ?? `Test ${label}` },
  });
  if (error || !data.user) throw new Error(`createTestUser(${label}): ${error?.message}`);
  const id = data.user.id;

  if (opts.onboarded ?? true) {
    const { error: e } = await admin.from("profiles").update({ onboarded: true }).eq("id", id);
    if (e) throw new Error(`createTestUser(${label}) onboarding: ${e.message}`);
  }

  const client = anonClient();
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password: TEST_PASSWORD,
  });
  if (signInError) throw new Error(`createTestUser(${label}) sign-in: ${signInError.message}`);

  return { id, email, username, password: TEST_PASSWORD, client };
}

export type PartyOverrides = Partial<{
  title: string;
  games: string[];
  start_time: string;
  end_time: string | null;
  timezone: string;
  location_name: string;
  address: string;
  latitude: number;
  longitude: number;
  capacity: number;
  join_mode: "open" | "approval";
  visibility: "public" | "invite";
  status: "draft" | "published" | "cancelled" | "completed";
  community_id: string | null;
}>;

/**
 * Creates a party the way the app does: as the host, through the API, so
 * the same policies and triggers run (chat is opened, the address moves to
 * event_locations). Starts in two days unless told otherwise.
 */
export async function createTestParty(host: TestUser, overrides: PartyOverrides = {}) {
  const start = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
  const { data, error } = await host.client
    .from("events")
    .insert({
      host_id: host.id,
      title: `Test party ${randomUUID().slice(0, 8)}`,
      event_type: "gaming_party",
      games: ["Mario Kart 8 Deluxe"],
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      timezone: "America/Chicago",
      location_name: "Test venue",
      address: "123 Test St, Chicago, IL",
      latitude: 41.9,
      longitude: -87.65,
      capacity: 4,
      status: "published",
      ...overrides,
    })
    .select("id, title")
    .single();
  if (error || !data) throw new Error(`createTestParty: ${error?.message}`);
  return data as { id: string; title: string };
}

/** A party that started ten minutes ago and runs two more hours. */
export const liveParty = (host: TestUser, extra: PartyOverrides = {}) =>
  createTestParty(host, { start_time: inMinutes(-10), end_time: inMinutes(120), ...extra });

/** RSVPs as the guest, through the API, like the RSVP sheet does. */
export async function rsvp(
  guest: TestUser,
  partyId: string,
  fields: { status?: string; guests?: number; message?: string } = {},
) {
  return guest.client
    .from("event_attendees")
    .insert({ event_id: partyId, user_id: guest.id, status: "going", ...fields })
    .select("id, status")
    .single();
}
