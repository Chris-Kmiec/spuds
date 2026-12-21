/**
 * The demo-parties switch and the admin list (migration 00042).
 */
import { afterAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestParty, createTestUser } from "../support/supabase";
import { sql } from "../support/world";

const mode = async () => (await sql<{ value: string }>(`select value from app_settings where key = 'demo_parties'`))[0].value;
afterAll(async () => {
  await sql(`update app_settings set value = 'show' where key = 'demo_parties'`);
});

describe("which parties are demos", () => {
  it("the seeded demo parties are marked, and a real host's party never is", async () => {
    const demos = await sql<{ n: string }>(`select count(*) as n from events where host_id::text like 'a0000000-%' and not demo`);
    expect(Number(demos[0].n)).toBe(0);
    const marked = await sql<{ n: string }>(`select count(*) as n from events where demo`);
    expect(Number(marked[0].n)).toBeGreaterThan(0);

    const host = await createTestUser("host");
    const party = await createTestParty(host);
    // A host can't mark their own party as a demo, on insert or later.
    await host.client.from("events").update({ demo: true } as never).eq("id", party.id);
    const { data } = await adminClient().from("events").select("demo").eq("id", party.id).single();
    expect(data!.demo).toBe(false);
  });
});

describe("the switch", () => {
  it("is readable by everyone, including signed-out visitors", async () => {
    const user = await createTestUser("reader");
    for (const client of [anonClient(), user.client]) {
      const { data, error } = await client.from("app_settings").select("key, value").eq("key", "demo_parties");
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
    }
  });

  it("can't be changed by a member, directly or through the function", async () => {
    const user = await createTestUser("member");
    const before = await mode();
    const direct = await user.client.from("app_settings").update({ value: "hide" }).eq("key", "demo_parties").select();
    expect(direct.data ?? []).toEqual([]);
    const insert = await user.client.from("app_settings").insert({ key: "x", value: "y" });
    expect(insert.error).not.toBeNull();
    const rpc = await user.client.rpc("set_demo_parties", { p_mode: "hide" });
    expect(rpc.error?.message).toMatch(/Only an admin/);
    const anon = await anonClient().rpc("set_demo_parties", { p_mode: "hide" });
    expect(anon.error).not.toBeNull();
    expect(await mode()).toBe(before);
  });

  it("can be changed by an admin, to known values only", async () => {
    const boss = await createTestUser("boss");
    await sql(`insert into app_admins (user_id) values ('${boss.id}')`);
    expect((await boss.client.rpc("is_admin")).data).toBe(true);

    for (const m of ["hide", "label", "show"]) {
      expect((await boss.client.rpc("set_demo_parties", { p_mode: m })).error).toBeNull();
      expect(await mode()).toBe(m);
    }
    const bad = await boss.client.rpc("set_demo_parties", { p_mode: "delete everything" });
    expect(bad.error?.message).toMatch(/Choose show, label or hide/);
    expect(await mode()).toBe("show");
  });
});

describe("admins", () => {
  it("nobody can make themselves an admin, or see who the admins are", async () => {
    const user = await createTestUser("climber");
    const boss = await createTestUser("boss");
    await sql(`insert into app_admins (user_id) values ('${boss.id}')`);

    expect((await user.client.rpc("is_admin")).data).toBe(false);
    const grab = await user.client.from("app_admins").insert({ user_id: user.id });
    expect(grab.error).not.toBeNull();
    expect((await user.client.rpc("is_admin")).data).toBe(false);

    const peek = await user.client.from("app_admins").select("user_id");
    expect(peek.data ?? []).toEqual([]);
    const own = await boss.client.from("app_admins").select("user_id");
    expect(own.data).toEqual([{ user_id: boss.id }]);
    const anon = await anonClient().from("app_admins").select("user_id");
    expect(anon.data ?? []).toEqual([]);
  });
});
