/**
 * Opening the inbox marks notifications read from the browser, with the
 * person's own session (src/app/(app)/notifications/mark-read.tsx). The
 * database, not the app, has to keep that update to their own rows.
 */
import { describe, expect, it } from "vitest";
import { adminClient, createTestUser, type TestUser } from "../support/supabase";

async function seedUnread(user: TestUser, body: string) {
  const { data, error } = await adminClient()
    .from("notifications")
    .insert({ user_id: user.id, type: "new_follow", body, link: "/discover" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

async function isRead(id: string) {
  const { data } = await adminClient().from("notifications").select("read").eq("id", id).single();
  return data?.read;
}

describe("marking notifications read", () => {
  it("the inbox's update touches your rows and nobody else's", async () => {
    const me = await createTestUser("reader");
    const other = await createTestUser("other");
    const mine = await seedUnread(me, "Someone followed you");
    const theirs = await seedUnread(other, "Someone followed you too");

    // Exactly what the browser sends when the inbox opens.
    const { error } = await me.client
      .from("notifications")
      .update({ read: true })
      .eq("user_id", me.id)
      .eq("read", false);
    expect(error).toBeNull();
    expect(await isRead(mine)).toBe(true);
    expect(await isRead(theirs)).toBe(false);

    // Aimed at someone else on purpose: nothing happens, no error leaks.
    const aimed = await me.client.from("notifications").update({ read: true }).eq("user_id", other.id).select("id");
    expect(aimed.error).toBeNull();
    expect(aimed.data).toEqual([]);
    expect(await isRead(theirs)).toBe(false);
  });
});
