/**
 * Usernames at sign-up. The app refuses a taken name before it reaches the
 * database (src/app/(auth)/actions.ts); the database still guarantees a
 * free one for Discord sign-ups and for two people racing for the same name
 * (handle_new_user, migration 00010).
 */
import { describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestUser } from "../support/supabase";

describe("usernames", () => {
  it("anyone can see whether a username exists, so sign-up can say it's taken", async () => {
    const existing = await createTestUser("seen");
    const { data, error } = await anonClient()
      .from("profiles")
      .select("id")
      .eq("username", existing.username)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data?.id).toBe(existing.id);
  });

  it("a sign-up the app didn't check still gets a free name, not an error", async () => {
    const existing = await createTestUser("clash");
    const admin = adminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: `${existing.username}_again@test.getspuds.com`,
      password: "spuds-test-pass-123",
      email_confirm: true,
      user_metadata: { username: existing.username },
    });
    expect(error).toBeNull();
    const { data: profile } = await admin.from("profiles").select("username").eq("id", data.user!.id).single();
    expect(profile!.username).not.toBe(existing.username);
    expect(profile!.username.startsWith(existing.username)).toBe(true);
  });
});
