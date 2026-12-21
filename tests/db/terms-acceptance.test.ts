/**
 * The record of agreeing to the Terms (migration 00041): written only by
 * accept_terms(), with the database's clock, and private to the person.
 */
import { describe, expect, it } from "vitest";
import { anonClient, createTestUser } from "../support/supabase";
import { sql } from "../support/world";

const record = async (userId: string) =>
  (await sql<{ at: string | null; version: string | null }>(
    `select accepted_terms_at as at, accepted_terms_version as version from profile_private where user_id = '${userId}'`,
  ))[0];

describe("accept_terms", () => {
  it("records the version and the database's time for the caller only", async () => {
    const user = await createTestUser("agree");
    const other = await createTestUser("other");
    expect((await record(user.id))?.at ?? null).toBeNull();

    const before = Date.now();
    expect((await user.client.rpc("accept_terms", { p_version: "2026-12-21" })).error).toBeNull();
    const saved = await record(user.id);
    expect(saved.version).toBe("2026-12-21");
    expect(Math.abs(new Date(saved.at!).getTime() - before)).toBeLessThan(60_000);
    expect((await record(other.id))?.at ?? null).toBeNull();
  });

  it("keeps the first time for the same version, and updates for a new one", async () => {
    const user = await createTestUser("again");
    await user.client.rpc("accept_terms", { p_version: "v1" });
    const first = await record(user.id);
    await new Promise((r) => setTimeout(r, 50));
    await user.client.rpc("accept_terms", { p_version: "v1" });
    expect((await record(user.id)).at).toEqual(first.at);
    await user.client.rpc("accept_terms", { p_version: "v2" });
    const second = await record(user.id);
    expect(second.version).toBe("v2");
    expect(new Date(second.at!).getTime()).toBeGreaterThan(new Date(first.at!).getTime());
  });

  it("needs a signed-in person and a sensible version", async () => {
    const user = await createTestUser("picky");
    expect((await anonClient().rpc("accept_terms", { p_version: "v1" })).error).not.toBeNull();
    expect((await user.client.rpc("accept_terms", { p_version: "" })).error?.message).toMatch(/Unknown version/);
    expect((await user.client.rpc("accept_terms", { p_version: "x".repeat(41) })).error?.message).toMatch(/Unknown version/);
  });

  it("can't be forged or back-dated by editing the row", async () => {
    const user = await createTestUser("forger");
    await user.client
      .from("profile_private")
      .upsert({ user_id: user.id, accepted_terms_at: "2020-01-01T00:00:00Z", accepted_terms_version: "forged" }, { onConflict: "user_id" });
    expect((await record(user.id))?.version ?? null).toBeNull();

    await user.client.rpc("accept_terms", { p_version: "real" });
    const real = await record(user.id);
    await user.client
      .from("profile_private")
      .update({ accepted_terms_at: "2020-01-01T00:00:00Z", accepted_terms_version: "forged", latitude: 42.33 })
      .eq("user_id", user.id);
    const after = await sql<{ at: string; version: string; latitude: number }>(
      `select accepted_terms_at as at, accepted_terms_version as version, latitude from profile_private where user_id = '${user.id}'`,
    );
    expect(after[0].version).toBe("real");
    expect(after[0].at).toEqual(real.at);
    // The rest of the row still saves normally.
    expect(Number(after[0].latitude)).toBe(42.33);
  });

  it("is private: nobody else can read it", async () => {
    const user = await createTestUser("private");
    const other = await createTestUser("nosy");
    await user.client.rpc("accept_terms", { p_version: "v1" });
    for (const client of [other.client, anonClient()]) {
      const { data } = await client.from("profile_private").select("accepted_terms_at").eq("user_id", user.id);
      expect(data ?? []).toEqual([]);
    }
    const mine = await user.client.from("profile_private").select("accepted_terms_version").eq("user_id", user.id).single();
    expect(mine.data?.accepted_terms_version).toBe("v1");
  });
});
